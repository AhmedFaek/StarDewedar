import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mock, test } from 'node:test'
import { editMessageSchema, editSyncQuerySchema } from '../src/modules/conversations/conversation.validation.js'

const state = {
    editCalls: [],
    closeCalls: [],
    findEditedCalls: [],
    editedRows: [],
    serverTime: new Date('2026-12-01T12:00:05.000Z'),
    foundConversation: null,
    messages: [],
    editResult: null,
    editError: null,
}

const repoUrl = new URL('../src/modules/conversations/conversation.repository.js', import.meta.url).href

mock.module(repoUrl, {
    exports: {
        editMessageAtomically: async (params) => {
            state.editCalls.push(params)
            if (state.editError) throw state.editError
            return state.editResult
        },
        closeConversationAtomically: async (id, opts) => {
            state.closeCalls.push({ id, opts })
            return { id, status: 'CLOSED' }
        },
        getDbServerTime: async () => state.serverTime,
        findEditedMessages: async (conversationId, opts) => {
            state.findEditedCalls.push({ conversationId, opts })
            return state.editedRows
        },
        findByIdForCustomer: async () => state.foundConversation,
        findById: async () => state.foundConversation,
        findMessages: async () => state.messages,
        markCustomerSeen: async () => {},
        updateStatus: async () => {},
    },
})

const service = await import('../src/modules/conversations/conversation.service.js')

const reset = () => {
    state.editCalls = []
    state.closeCalls = []
    state.findEditedCalls = []
    state.editedRows = []
    state.serverTime = new Date('2026-12-01T12:00:05.000Z')
    state.foundConversation = { id: 'c1', customer_id: 'u1', status: 'OPEN', updated_at: new Date('2026-12-01T11:00:00.000Z') }
    state.messages = []
    state.editResult = {
        id: 'm1',
        conversation_id: 'c1',
        sender_type: 'CUSTOMER',
        sender_id: 'u1',
        message_type: 'TEXT',
        content: 'Updated text',
        product_id: null,
        created_at: new Date('2026-12-01T11:55:00.000Z'),
        edited_at: new Date('2026-12-01T12:00:00.000Z'),
        product: null,
    }
    state.editError = null
}

test('editMessageSchema trims valid content and accepts null or ISO expected_edited_at', () => {
    const firstEdit = editMessageSchema.safeParse({
        content: '  Hello updated  ',
        expected_edited_at: null,
    })
    assert.equal(firstEdit.success, true)
    assert.equal(firstEdit.data.content, 'Hello updated')
    assert.equal(firstEdit.data.expected_edited_at, null)

    const secondEdit = editMessageSchema.safeParse({
        content: 'Second edit',
        expected_edited_at: '2026-12-01T12:00:00.123Z',
    })
    assert.equal(secondEdit.success, true)
    assert.equal(secondEdit.data.expected_edited_at, '2026-12-01T12:00:00.123Z')
})

test('editMessageSchema rejects empty, whitespace-only, >2000 chars, missing or invalid expected_edited_at', () => {
    assert.equal(editMessageSchema.safeParse({ content: '', expected_edited_at: null }).success, false)
    assert.equal(editMessageSchema.safeParse({ content: '   \n\t  ', expected_edited_at: null }).success, false)
    assert.equal(editMessageSchema.safeParse({ content: 'a'.repeat(2001), expected_edited_at: null }).success, false)
    assert.equal(editMessageSchema.safeParse({ content: 'ok' }).success, false)
    assert.equal(editMessageSchema.safeParse({ content: 'ok', expected_edited_at: 'not-a-timestamp' }).success, false)
    assert.equal(editMessageSchema.safeParse({ content: 'ok', expected_edited_at: '' }).success, false)
})

test('editSyncQuerySchema rejects editedSinceId without editedSince and invalid formats', () => {
    assert.equal(editSyncQuerySchema.safeParse({ editedSinceId: randomUUID() }).success, false)
    assert.equal(editSyncQuerySchema.safeParse({ editedSince: 'bad-date' }).success, false)
    assert.equal(
        editSyncQuerySchema.safeParse({ editedSince: '2026-12-01T12:00:00.000Z', editedSinceId: 'not-uuid' }).success,
        false
    )
    assert.equal(
        editSyncQuerySchema.safeParse({ editedSince: '2026-12-01T12:00:00.000Z', editedSinceId: randomUUID() }).success,
        true
    )
})

test('service.editMessage and service.adminEditMessage forward actor identity and expectedSenderType', async () => {
    reset()
    await service.editMessage('cust-1', 'conv-1', 'msg-1', {
        content: 'Customer edit',
        expected_edited_at: null,
    })
    assert.deepEqual(state.editCalls[0], {
        conversationId: 'conv-1',
        messageId: 'msg-1',
        expectedSenderType: 'CUSTOMER',
        actorId: 'cust-1',
        content: 'Customer edit',
        expectedEditedAt: null,
    })

    await service.adminEditMessage('admin-1', 'conv-1', 'msg-2', {
        content: 'Admin edit',
        expected_edited_at: '2026-12-01T12:00:00.000Z',
    })
    assert.deepEqual(state.editCalls[1], {
        conversationId: 'conv-1',
        messageId: 'msg-2',
        expectedSenderType: 'ADMIN',
        actorId: 'admin-1',
        content: 'Admin edit',
        expectedEditedAt: '2026-12-01T12:00:00.000Z',
    })
})

test('closeConversation and adminCloseConversation use closeConversationAtomically', async () => {
    reset()
    await service.closeConversation('cust-1', 'conv-1')
    await service.adminCloseConversation('conv-2')
    assert.deepEqual(state.closeCalls, [
        { id: 'conv-1', opts: { customerId: 'cust-1' } },
        { id: 'conv-2', opts: undefined },
    ])
})

test('getMyMessages applies 2-second overlap on steady editedSince poll and returns serverTime', async () => {
    reset()
    const editedSince = '2026-12-01T12:00:00.000Z'
    state.editedRows = [
        { id: 'old-msg', content: 'Edited old', edited_at: new Date('2026-12-01T11:59:59.500Z') },
    ]

    const res = await service.getMyMessages('u1', 'c1', { editedSince })
    assert.equal(state.findEditedCalls.length, 1)
    assert.equal(state.findEditedCalls[0].opts.since.toISOString(), '2026-12-01T11:59:58.000Z')
    assert.equal(state.findEditedCalls[0].opts.sinceId, null)
    assert.equal(res.editedMessages.length, 1)
    assert.equal(res.hasMoreEdits, false)
    assert.equal(res.nextEditCursor, null)
    assert.equal(res.serverTime, '2026-12-01T12:00:05.000Z')
})

test('getMyMessages keyset continuation uses exact cursor without overlap and sets nextEditCursor when >100 rows', async () => {
    reset()
    const cursorId = randomUUID()
    const editedSince = '2026-12-01T12:00:00.000Z'
    state.editedRows = Array.from({ length: 101 }, (_, i) => ({
        id: `m-${String(i).padStart(3, '0')}`,
        content: `edited-${i}`,
        edited_at: new Date('2026-12-01T12:00:01.000Z'),
    }))

    const res = await service.getMyMessages('u1', 'c1', { editedSince, editedSinceId: cursorId })
    assert.equal(state.findEditedCalls[0].opts.since.toISOString(), editedSince)
    assert.equal(state.findEditedCalls[0].opts.sinceId, cursorId)
    assert.equal(res.editedMessages.length, 100)
    assert.equal(res.hasMoreEdits, true)
    assert.deepEqual(res.nextEditCursor, {
        editedAt: '2026-12-01T12:00:01.000Z',
        id: 'm-099',
    })
})

test('getMyMessages rejects invalid editedSince with 400', async () => {
    reset()
    await assert.rejects(
        () => service.getMyMessages('u1', 'c1', { editedSince: 'invalid' }),
        (err) => err.status === 400 && err.code === 'VALIDATION_ERROR'
    )
})
