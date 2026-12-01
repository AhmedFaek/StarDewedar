import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

const state = { calls: [], nextResponse: null }

const apiClientUrl = new URL('./apiClient.js', import.meta.url).href
const constantsUrl = new URL('../utils/constants.js', import.meta.url).href

mock.module(constantsUrl, {
  exports: {
    API_BASE_URL: 'http://localhost:5000/api',
  },
})

mock.module(apiClientUrl, {
  exports: {
    apiClient: async (url, options = {}) => {
      state.calls.push({ url, options })
      return state.nextResponse
    },
    handleApiResponse: async (response) => {
      if (!response.ok) {
        const errorData = await response.json()
        const err = new Error(errorData.message || `HTTP ${response.status}`)
        err.status = response.status
        err.code = errorData.code
        throw err
      }
      return response.json()
    },
  },
})

const convService = await import('./conversationService.js')

const makeRes = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

test('editConversationMessage calls PATCH /api/dashboard/conversations/:id/messages/:messageId with null and ISO expected_edited_at', async () => {
  state.calls = []
  state.nextResponse = makeRes({ success: true, data: { id: 'm1', content: 'Hi', edited_at: '2026-12-01T12:00:00.000Z' } }, 200)

  const res1 = await convService.editConversationMessage('c1', 'm1', 'Hi', null)
  assert.equal(res1.success, true)
  assert.equal(state.calls[0].url, 'http://localhost:5000/api/dashboard/conversations/c1/messages/m1')
  assert.equal(state.calls[0].options.method, 'PATCH')
  assert.deepEqual(JSON.parse(state.calls[0].options.body), {
    content: 'Hi',
    expected_edited_at: null,
  })

  state.calls = []
  state.nextResponse = makeRes({ success: true, data: { id: 'm1', content: 'Hi 2', edited_at: '2026-12-01T12:00:01.000Z' } }, 200)
  await convService.editConversationMessage('c1', 'm1', 'Hi 2', '2026-12-01T12:00:00.000Z')
  assert.deepEqual(JSON.parse(state.calls[0].options.body), {
    content: 'Hi 2',
    expected_edited_at: '2026-12-01T12:00:00.000Z',
  })
})

test('editConversationMessage propagates 409 MESSAGE_EDIT_CONFLICT error code', async () => {
  state.calls = []
  state.nextResponse = makeRes({ code: 'MESSAGE_EDIT_CONFLICT', message: 'Conflict' }, 409)

  await assert.rejects(
    () => convService.editConversationMessage('c1', 'm1', 'Hi', '2026-12-01T12:00:00.000Z'),
    (err) => err.status === 409 && err.code === 'MESSAGE_EDIT_CONFLICT'
  )
})

test('getMessages serializes editedSince and editedSinceId and omits undefined params', async () => {
  state.calls = []
  state.nextResponse = makeRes({ success: true, data: { messages: [] } }, 200)

  await convService.getMessages('c1', {
    limit: 30,
    editedSince: '2026-12-01T12:00:00.000Z',
    editedSinceId: undefined,
  })
  assert.equal(
    state.calls[0].url,
    'http://localhost:5000/api/dashboard/conversations/c1/messages?limit=30&editedSince=2026-12-01T12%3A00%3A00.000Z'
  )

  state.calls = []
  state.nextResponse = makeRes({ success: true, data: { messages: [] } }, 200)
  await convService.getMessages('c1', {
    limit: 30,
    editedSince: '2026-12-01T12:00:00.000Z',
    editedSinceId: 'msg-99',
  })
  assert.equal(
    state.calls[0].url,
    'http://localhost:5000/api/dashboard/conversations/c1/messages?limit=30&editedSince=2026-12-01T12%3A00%3A00.000Z&editedSinceId=msg-99'
  )
})
