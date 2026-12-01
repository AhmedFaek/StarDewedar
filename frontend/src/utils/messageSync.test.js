import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  MESSAGE_EDIT_WINDOW_MS,
  canCustomerEditMessage,
  computeClockOffsetMs,
  isWithinEditWindow,
  pollConversationWithEditDrain,
  reconcilePolledMessages,
  shouldApplyMessageEdit,
} from './messageSync.js'
import { getApiErrorMessage } from './apiErrorHandler.js'

const t = (iso) => new Date(iso).getTime()

test('computeClockOffsetMs and isWithinEditWindow enforce strict < 15 minutes boundary', () => {
  const createdAt = '2026-12-01T12:00:00.000Z'
  const createdMs = t(createdAt)

  // Strictly less than 15 minutes -> allowed
  assert.equal(
    isWithinEditWindow(createdAt, { clockOffsetMs: 0, localNowMs: createdMs + MESSAGE_EDIT_WINDOW_MS - 1 }),
    true
  )
  // Exactly 15 minutes -> prohibited
  assert.equal(
    isWithinEditWindow(createdAt, { clockOffsetMs: 0, localNowMs: createdMs + MESSAGE_EDIT_WINDOW_MS }),
    false
  )
  // Server clock ahead by 10 seconds -> uses server offset
  const offset = computeClockOffsetMs('2026-12-01T12:15:00.000Z', t('2026-12-01T12:14:50.000Z'))
  assert.equal(offset, 10000)
  assert.equal(
    isWithinEditWindow(createdAt, { clockOffsetMs: offset, localNowMs: t('2026-12-01T12:14:50.000Z') }),
    false
  )
})

test('canCustomerEditMessage checks ownership, sender_type, message_type, open status, and 15m window', () => {
  const now = t('2026-12-01T12:05:00.000Z')
  const baseMsg = {
    id: 'm1',
    sender_type: 'CUSTOMER',
    sender_id: 'cust-1',
    message_type: 'TEXT',
    created_at: '2026-12-01T12:00:00.000Z',
  }

  assert.equal(
    canCustomerEditMessage(baseMsg, { currentUserId: 'cust-1', conversationStatus: 'OPEN', localNowMs: now }),
    true
  )
  // Closed conversation
  assert.equal(
    canCustomerEditMessage(baseMsg, { currentUserId: 'cust-1', conversationStatus: 'CLOSED', localNowMs: now }),
    false
  )
  // Another customer
  assert.equal(
    canCustomerEditMessage(baseMsg, { currentUserId: 'cust-2', conversationStatus: 'OPEN', localNowMs: now }),
    false
  )
  // Admin message
  assert.equal(
    canCustomerEditMessage({ ...baseMsg, sender_type: 'ADMIN' }, { currentUserId: 'cust-1', conversationStatus: 'OPEN', localNowMs: now }),
    false
  )
  // Product / System messages
  assert.equal(
    canCustomerEditMessage({ ...baseMsg, message_type: 'PRODUCT' }, { currentUserId: 'cust-1', conversationStatus: 'OPEN', localNowMs: now }),
    false
  )
  assert.equal(
    canCustomerEditMessage({ ...baseMsg, sender_type: 'SYSTEM', sender_id: null }, { currentUserId: 'cust-1', conversationStatus: 'OPEN', localNowMs: now }),
    false
  )
  // Expired message
  assert.equal(
    canCustomerEditMessage(baseMsg, { currentUserId: 'cust-1', conversationStatus: 'OPEN', localNowMs: t('2026-12-01T12:15:00.000Z') }),
    false
  )
})

test('reconcilePolledMessages updates an edited message outside the latest 30 without scrolling', () => {
  const prev = Array.from({ length: 40 }, (_, i) => ({
    id: `m-${i}`,
    content: `Original ${i}`,
    created_at: new Date(t('2026-12-01T12:00:00.000Z') + i * 1000).toISOString(),
    edited_at: null,
  }))
  const latest30NewestFirst = prev.slice(10).reverse()

  const result = reconcilePolledMessages(prev, {
    polledNewestFirst: latest30NewestFirst,
    editedMessages: [
      { id: 'm-0', content: 'Edited oldest message', edited_at: '2026-12-01T12:05:00.000Z' },
    ],
    lastMessageId: 'm-39',
  })

  assert.equal(result.changed, true)
  assert.equal(result.hasNewMessage, false)
  assert.equal(result.messages.length, 40)
  assert.equal(result.messages[0].content, 'Edited oldest message')
  assert.equal(result.messages[0].edited_at, '2026-12-01T12:05:00.000Z')
  // Unchanged messages keep original reference
  assert.equal(result.messages[1], prev[1])
})

test('reconcilePolledMessages deduplicates overlapping 2-second edits and never regresses newer edited_at', () => {
  const prev = [
    { id: 'm-1', content: 'Version 2', edited_at: '2026-12-01T12:05:02.000Z' },
  ]

  // Stale overlapping edit must be ignored
  const stale = reconcilePolledMessages(prev, {
    polledNewestFirst: prev,
    editedMessages: [
      { id: 'm-1', content: 'Version 1', edited_at: '2026-12-01T12:05:01.000Z' },
    ],
    lastMessageId: 'm-1',
  })
  assert.equal(stale.changed, false)
  assert.equal(stale.messages, prev)
  assert.equal(stale.messages[0].content, 'Version 2')

  // Duplicate entries in same batch pick newest edited_at
  const dupes = reconcilePolledMessages(prev, {
    polledNewestFirst: prev,
    editedMessages: [
      { id: 'm-1', content: 'Version 3', edited_at: '2026-12-01T12:05:03.000Z' },
      { id: 'm-1', content: 'Version 2', edited_at: '2026-12-01T12:05:02.000Z' },
    ],
    lastMessageId: 'm-1',
  })
  assert.equal(dupes.changed, true)
  assert.equal(dupes.hasNewMessage, false)
  assert.equal(dupes.messages[0].content, 'Version 3')
  assert.equal(dupes.messages[0].edited_at, '2026-12-01T12:05:03.000Z')
})

test('reconcilePolledMessages appends genuinely new messages and signals scroll', () => {
  const prev = [
    { id: 'm-1', content: 'First', edited_at: null },
  ]
  const result = reconcilePolledMessages(prev, {
    polledNewestFirst: [
      { id: 'm-2', content: 'Second', edited_at: null },
      { id: 'm-1', content: 'First', edited_at: null },
    ],
    editedMessages: [],
    lastMessageId: 'm-1',
  })

  assert.equal(result.hasNewMessage, true)
  assert.equal(result.latestMessageId, 'm-2')
  assert.deepEqual(result.messages.map((m) => m.id), ['m-1', 'm-2'])
})

test('pollConversationWithEditDrain drains >100 edits using keyset cursor and preserves initial serverTime watermark', async () => {
  const calls = []
  const batch1Edits = Array.from({ length: 100 }, (_, i) => ({
    id: `m-${i}`,
    content: `Edit ${i}`,
    edited_at: '2026-12-01T12:01:00.000Z',
  }))
  const batch2Edits = Array.from({ length: 15 }, (_, i) => ({
    id: `m-${100 + i}`,
    content: `Edit ${100 + i}`,
    edited_at: '2026-12-01T12:01:00.000Z',
  }))

  const fetchPage = async (_id, params) => {
    calls.push(params)
    if (!params.editedSinceId) {
      return {
        data: {
          messages: [],
          editedMessages: batch1Edits,
          hasMoreEdits: true,
          nextEditCursor: { editedAt: '2026-12-01T12:01:00.000Z', id: 'm-99' },
          serverTime: '2026-12-01T12:01:05.000Z',
        },
      }
    }
    return {
      data: {
        messages: [],
        editedMessages: batch2Edits,
        hasMoreEdits: false,
        nextEditCursor: null,
        serverTime: '2026-12-01T12:01:06.000Z',
      },
    }
  }

  const res = await pollConversationWithEditDrain({
    fetchPage,
    conversationId: 'c1',
    limit: 30,
    editedSince: '2026-12-01T12:00:00.000Z',
  })

  assert.equal(calls.length, 2)
  assert.deepEqual(calls[0], { limit: 30, editedSince: '2026-12-01T12:00:00.000Z' })
  assert.deepEqual(calls[1], {
    limit: 30,
    editedSince: '2026-12-01T12:01:00.000Z',
    editedSinceId: 'm-99',
  })
  assert.equal(res.editedMessages.length, 115)
  assert.equal(res.drainedAll, true)
  // Must preserve the FIRST response's serverTime watermark across the drain cycle
  assert.equal(res.nextWatermark, '2026-12-01T12:01:05.000Z')
})

test('pollConversationWithEditDrain rejects on failed continuation batch so watermark is not advanced', async () => {
  let attempt = 0
  const fetchPage = async () => {
    attempt += 1
    if (attempt === 1) {
      return {
        data: {
          messages: [],
          editedMessages: [{ id: 'm-1', content: 'E1', edited_at: '2026-12-01T12:01:00.000Z' }],
          hasMoreEdits: true,
          nextEditCursor: { editedAt: '2026-12-01T12:01:00.000Z', id: 'm-1' },
          serverTime: '2026-12-01T12:01:05.000Z',
        },
      }
    }
    throw new Error('Network failure during drain')
  }

  await assert.rejects(
    () => pollConversationWithEditDrain({ fetchPage, conversationId: 'c1', editedSince: '2026-12-01T12:00:00.000Z' }),
    /Network failure during drain/
  )
})

test('shouldApplyMessageEdit handles null, invalid, and equal-timestamp edge cases', () => {
  assert.equal(shouldApplyMessageEdit({ id: 'm1', content: 'a', edited_at: null }, { id: 'm1', content: 'b', edited_at: '2026-12-01T12:00:00.000Z' }), true)
  assert.equal(shouldApplyMessageEdit({ id: 'm1', content: 'a', edited_at: '2026-12-01T12:00:00.000Z' }, { id: 'm1', content: 'a', edited_at: '2026-12-01T12:00:00.000Z' }), false)
  assert.equal(shouldApplyMessageEdit({ id: 'm1', content: 'a', edited_at: null }, { id: 'm1', content: 'a', edited_at: null }), false)
})

test('getApiErrorMessage maps Phase 2 message editing error codes to translation keys', () => {
  const fakeT = (key) => `tr:${key}`
  assert.equal(
    getApiErrorMessage({ status: 409, code: 'MESSAGE_EDIT_WINDOW_EXPIRED', message: 'Expired' }, { t: fakeT }),
    'tr:messages.editErrors.windowExpired'
  )
  assert.equal(
    getApiErrorMessage({ status: 409, code: 'CONVERSATION_CLOSED', message: 'Closed' }, { t: fakeT }),
    'tr:messages.editErrors.conversationClosed'
  )
  assert.equal(
    getApiErrorMessage({ status: 409, code: 'MESSAGE_EDIT_CONFLICT', message: 'Conflict' }, { t: fakeT }),
    'tr:messages.editErrors.conflict'
  )
  assert.equal(
    getApiErrorMessage({ status: 403, code: 'MESSAGE_EDIT_FORBIDDEN', message: 'Forbidden' }, { t: fakeT }),
    'tr:messages.editErrors.forbidden'
  )
  assert.equal(
    getApiErrorMessage({ status: 400, code: 'MESSAGE_NOT_EDITABLE', message: 'Not editable' }, { t: fakeT }),
    'tr:messages.editErrors.notEditable'
  )
})
