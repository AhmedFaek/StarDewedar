import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  MESSAGE_EDIT_WINDOW_MS,
  canAdminEditMessage,
  computeClockOffsetMs,
  getAdminEditErrorMessage,
  isWithinEditWindow,
  pollConversationWithEditDrain,
  reconcilePolledMessages,
} from './messageSync.js'
import { getCurrentUser } from './auth.js'

const t = (iso) => new Date(iso).getTime()

test('canAdminEditMessage enforces strict per-admin ownership, open status, TEXT type, and <15m window', () => {
  const now = t('2026-12-01T12:05:00.000Z')
  const ownAdminMsg = {
    id: 'm1',
    sender_type: 'ADMIN',
    sender_id: 'admin-1',
    message_type: 'TEXT',
    created_at: '2026-12-01T12:00:00.000Z',
  }

  // Own admin TEXT message in OPEN conversation within 15m -> allowed
  assert.equal(
    canAdminEditMessage(ownAdminMsg, { currentUserId: 'admin-1', conversationStatus: 'OPEN', localNowMs: now }),
    true
  )
  // Another admin (including super_admin) CANNOT edit admin-1's message
  assert.equal(
    canAdminEditMessage(ownAdminMsg, { currentUserId: 'super-admin-2', conversationStatus: 'OPEN', localNowMs: now }),
    false
  )
  // Customer message -> prohibited
  assert.equal(
    canAdminEditMessage(
      { ...ownAdminMsg, sender_type: 'CUSTOMER', sender_id: 'cust-1' },
      { currentUserId: 'admin-1', conversationStatus: 'OPEN', localNowMs: now }
    ),
    false
  )
  // SYSTEM and PRODUCT messages -> prohibited
  assert.equal(
    canAdminEditMessage(
      { ...ownAdminMsg, sender_type: 'SYSTEM', sender_id: null },
      { currentUserId: 'admin-1', conversationStatus: 'OPEN', localNowMs: now }
    ),
    false
  )
  assert.equal(
    canAdminEditMessage(
      { ...ownAdminMsg, message_type: 'PRODUCT' },
      { currentUserId: 'admin-1', conversationStatus: 'OPEN', localNowMs: now }
    ),
    false
  )
  // Closed conversation -> prohibited
  assert.equal(
    canAdminEditMessage(ownAdminMsg, { currentUserId: 'admin-1', conversationStatus: 'CLOSED', localNowMs: now }),
    false
  )
  // Exact 15-minute boundary -> prohibited
  assert.equal(
    canAdminEditMessage(ownAdminMsg, {
      currentUserId: 'admin-1',
      conversationStatus: 'OPEN',
      localNowMs: t('2026-12-01T12:00:00.000Z') + MESSAGE_EDIT_WINDOW_MS,
    }),
    false
  )
})

test('computeClockOffsetMs and isWithinEditWindow respect server clock offset', () => {
  const createdAt = '2026-12-01T12:00:00.000Z'
  const offset = computeClockOffsetMs('2026-12-01T12:15:00.000Z', t('2026-12-01T12:14:30.000Z'))
  assert.equal(offset, 30000)
  assert.equal(
    isWithinEditWindow(createdAt, { clockOffsetMs: offset, localNowMs: t('2026-12-01T12:14:30.000Z') }),
    false
  )
  assert.equal(
    isWithinEditWindow(createdAt, { clockOffsetMs: offset, localNowMs: t('2026-12-01T12:14:29.999Z') }),
    true
  )
})

test('reconcilePolledMessages updates edited messages outside latest 30 without scrolling and deduplicates overlap', () => {
  const prev = Array.from({ length: 35 }, (_, i) => ({
    id: `m-${i}`,
    content: `Original ${i}`,
    created_at: new Date(t('2026-12-01T12:00:00.000Z') + i * 1000).toISOString(),
    edited_at: null,
  }))
  const latest30NewestFirst = prev.slice(5).reverse()

  const res = reconcilePolledMessages(prev, {
    polledNewestFirst: latest30NewestFirst,
    editedMessages: [
      { id: 'm-0', content: 'Edited older v1', edited_at: '2026-12-01T12:05:00.000Z' },
      { id: 'm-0', content: 'Edited older v2', edited_at: '2026-12-01T12:05:01.000Z' },
    ],
    lastMessageId: 'm-34',
  })

  assert.equal(res.changed, true)
  assert.equal(res.hasNewMessage, false)
  assert.equal(res.messages.length, 35)
  assert.equal(res.messages[0].content, 'Edited older v2')
  assert.equal(res.messages[0].edited_at, '2026-12-01T12:05:01.000Z')

  // Stale overlapping poll does not regress edited_at
  const stale = reconcilePolledMessages(res.messages, {
    polledNewestFirst: latest30NewestFirst,
    editedMessages: [
      { id: 'm-0', content: 'Edited older v1', edited_at: '2026-12-01T12:05:00.000Z' },
    ],
    lastMessageId: 'm-34',
  })
  assert.equal(stale.changed, false)
  assert.equal(stale.messages[0].content, 'Edited older v2')
})

test('pollConversationWithEditDrain drains >100 edits preserving first serverTime and rejects on failed batch', async () => {
  const calls = []
  const fetchPage = async (_id, params) => {
    calls.push(params)
    if (!params.editedSinceId) {
      return {
        data: {
          messages: [],
          editedMessages: Array.from({ length: 100 }, (_, i) => ({
            id: `m-${i}`,
            content: `E${i}`,
            edited_at: '2026-12-01T12:01:00.000Z',
          })),
          hasMoreEdits: true,
          nextEditCursor: { editedAt: '2026-12-01T12:01:00.000Z', id: 'm-99' },
          serverTime: '2026-12-01T12:01:05.000Z',
        },
      }
    }
    return {
      data: {
        messages: [],
        editedMessages: Array.from({ length: 12 }, (_, i) => ({
          id: `m-${100 + i}`,
          content: `E${100 + i}`,
          edited_at: '2026-12-01T12:01:00.000Z',
        })),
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
  assert.equal(res.editedMessages.length, 112)
  assert.equal(res.drainedAll, true)
  assert.equal(res.nextWatermark, '2026-12-01T12:01:05.000Z')

  // Failed continuation batch throws so caller preserves previous watermark
  await assert.rejects(
    () => pollConversationWithEditDrain({
      fetchPage: async (_id, params) => {
        if (!params.editedSinceId) {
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
        throw new Error('Drain failed')
      },
      conversationId: 'c1',
      editedSince: '2026-12-01T12:00:00.000Z',
    }),
    /Drain failed/
  )
})

test('getAdminEditErrorMessage translates all Phase 2 backend error codes', () => {
  const fakeT = (key) => `tr:${key}`
  assert.equal(getAdminEditErrorMessage({ code: 'MESSAGE_EDIT_WINDOW_EXPIRED' }, fakeT), 'tr:conversations.editErrors.windowExpired')
  assert.equal(getAdminEditErrorMessage({ code: 'CONVERSATION_CLOSED' }, fakeT), 'tr:conversations.editErrors.conversationClosed')
  assert.equal(getAdminEditErrorMessage({ code: 'MESSAGE_EDIT_CONFLICT' }, fakeT), 'tr:conversations.editErrors.conflict')
  assert.equal(getAdminEditErrorMessage({ code: 'MESSAGE_EDIT_FORBIDDEN' }, fakeT), 'tr:conversations.editErrors.forbidden')
  assert.equal(getAdminEditErrorMessage({ code: 'MESSAGE_NOT_EDITABLE' }, fakeT), 'tr:conversations.editErrors.notEditable')
  assert.equal(getAdminEditErrorMessage({ status: 429 }, fakeT), 'tr:conversations.editErrors.rateLimited')
})

test('getCurrentUser decodes base64url JWT with UTF-8 Arabic name safely', () => {
  const payload = { userId: 'admin-utf8-1', role: 'sales_support_manager', name: 'أحمد' }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  globalThis.localStorage = {
    getItem: (k) => (k === 'accessToken' ? `header.${encoded}.sig` : null),
  }
  const user = getCurrentUser()
  assert.deepEqual(user, payload)
})
