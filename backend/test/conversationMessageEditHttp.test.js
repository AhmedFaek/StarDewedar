import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { mock, test } from 'node:test'

Object.assign(process.env, {
    NODE_ENV: 'test',
    PORT: '0',
    DATABASE_URL: 'postgresql://localhost:5432/test',
    JWT_SECRET: 'conv-edit-http-access-test-secret',
    JWT_REFRESH_SECRET: 'conv-edit-http-refresh-test-secret',
    CLOUDINARY_NAME: 'test-cloud',
    CLOUDINARY_KEY: 'test-key',
    CLOUDINARY_SECRET: 'test-secret',
    YAHOO_EMAIL: 'test@example.invalid',
    YAHOO_PASSWORD: 'test-password',
    FRONTEND_URL: 'http://localhost:3000',
    TURNSTILE_SECRET_KEY: 'test-turnstile-secret',
    VERIFICATION_CODE_PEPPER: '0123456789abcdef0123456789abcdef',
})

const state = {
    editResult: null,
    editError: null,
    lastEditArgs: null,
    foundConversation: null,
    messages: [],
    editedRows: [],
}

const authMiddlewareUrl = new URL('../src/middleware/auth.middleware.js', import.meta.url).href
const convRepoUrl = new URL('../src/modules/conversations/conversation.repository.js', import.meta.url).href

const fakeAuth = (req, res, next) => {
    const userId = req.headers['x-test-user-id']
    const role = req.headers['x-test-user-role']
    if (typeof userId !== 'string' || typeof role !== 'string') {
        return res.status(401).json({ message: 'Unauthorized' })
    }
    req.user = { userId, role, name: 'Test User' }
    return next()
}

mock.module(authMiddlewareUrl, {
    exports: {
        default: fakeAuth,
        optionalAuth: (_req, _res, next) => next(),
        setUserLookup: () => {},
    },
})

mock.module(convRepoUrl, {
    exports: {
        editMessageAtomically: async (args) => {
            state.lastEditArgs = args
            if (state.editError) throw state.editError
            return state.editResult
        },
        closeConversationAtomically: async (id) => ({ id, status: 'CLOSED' }),
        getDbServerTime: async () => new Date('2026-12-01T12:00:05.000Z'),
        findEditedMessages: async () => state.editedRows,
        findByIdForCustomer: async () => state.foundConversation,
        findById: async () => state.foundConversation,
        findMessages: async () => state.messages,
        markCustomerSeen: async () => {},
        updateStatus: async () => {},
    },
})

const { default: app } = await import('../src/app.js')
const { adminEditMessageLimiterKeyGenerator } = await import('../src/modules/dashboard/dashboard.routes.js')

const server = app.listen(0)
await once(server, 'listening')
const { port } = server.address()
const baseUrl = `http://127.0.0.1:${port}`

const request = async (path, { method = 'PATCH', userId, role, body } = {}) => {
    const headers = { 'Content-Type': 'application/json' }
    if (userId && role) {
        headers['x-test-user-id'] = userId
        headers['x-test-user-role'] = role
    }
    const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
    const json = await res.json().catch(() => null)
    return { status: res.status, json }
}

const convId = randomUUID()
const msgId = randomUUID()

const reset = () => {
    state.editError = null
    state.lastEditArgs = null
    state.foundConversation = { id: convId, customer_id: 'cust-1', status: 'OPEN', updated_at: new Date() }
    state.messages = []
    state.editedRows = []
    state.editResult = {
        id: msgId,
        conversation_id: convId,
        sender_type: 'CUSTOMER',
        sender_id: 'cust-1',
        message_type: 'TEXT',
        content: 'Updated message',
        product_id: null,
        created_at: '2026-12-01T11:55:00.000Z',
        edited_at: '2026-12-01T12:00:00.000Z',
        product: null,
    }
}

test('unauthenticated requests return 401 on customer and admin edit endpoints', async () => {
    reset()
    const c = await request(`/api/conversations/${convId}/messages/${msgId}`, {
        body: { content: 'hi', expected_edited_at: null },
    })
    const a = await request(`/api/dashboard/conversations/${convId}/messages/${msgId}`, {
        body: { content: 'hi', expected_edited_at: null },
    })
    assert.equal(c.status, 401)
    assert.equal(a.status, 401)
})

test('role and permission gates enforce 403 across customer, catalog_manager, and admin routes', async () => {
    reset()
    const adminOnCustomer = await request(`/api/conversations/${convId}/messages/${msgId}`, {
        userId: 'admin-1',
        role: 'super_admin',
        body: { content: 'hi', expected_edited_at: null },
    })
    assert.equal(adminOnCustomer.status, 403)

    const customerOnAdmin = await request(`/api/dashboard/conversations/${convId}/messages/${msgId}`, {
        userId: 'cust-1',
        role: 'customer',
        body: { content: 'hi', expected_edited_at: null },
    })
    assert.equal(customerOnAdmin.status, 403)

    const catalogMgrOnAdmin = await request(`/api/dashboard/conversations/${convId}/messages/${msgId}`, {
        userId: 'cat-1',
        role: 'catalog_manager',
        body: { content: 'hi', expected_edited_at: null },
    })
    assert.equal(catalogMgrOnAdmin.status, 403)
})

test('invalid UUIDs and invalid payloads return 400 with structured error', async () => {
    reset()
    const badConvId = await request(`/api/conversations/not-a-uuid/messages/${msgId}`, {
        userId: 'cust-1',
        role: 'customer',
        body: { content: 'hi', expected_edited_at: null },
    })
    assert.equal(badConvId.status, 400)

    const badMsgId = await request(`/api/conversations/${convId}/messages/not-a-uuid`, {
        userId: 'cust-1',
        role: 'customer',
        body: { content: 'hi', expected_edited_at: null },
    })
    assert.equal(badMsgId.status, 400)

    const emptyContent = await request(`/api/conversations/${convId}/messages/${msgId}`, {
        userId: 'cust-1',
        role: 'customer',
        body: { content: '   ', expected_edited_at: null },
    })
    assert.equal(emptyContent.status, 400)
    assert.equal(emptyContent.json.code, 'VALIDATION_ERROR')

    const tooLong = await request(`/api/conversations/${convId}/messages/${msgId}`, {
        userId: 'cust-1',
        role: 'customer',
        body: { content: 'x'.repeat(2001), expected_edited_at: null },
    })
    assert.equal(tooLong.status, 400)

    const missingExpected = await request(`/api/conversations/${convId}/messages/${msgId}`, {
        userId: 'cust-1',
        role: 'customer',
        body: { content: 'valid' },
    })
    assert.equal(missingExpected.status, 400)
    assert.equal(missingExpected.json.code, 'VALIDATION_ERROR')
})

test('valid customer and admin PATCH edits return 200 with edited_at', async () => {
    reset()
    const custRes = await request(`/api/conversations/${convId}/messages/${msgId}`, {
        userId: 'cust-1',
        role: 'customer',
        body: { content: '  Updated message  ', expected_edited_at: null },
    })
    assert.equal(custRes.status, 200)
    assert.equal(custRes.json.success, true)
    assert.equal(custRes.json.data.edited_at, '2026-12-01T12:00:00.000Z')
    assert.equal(state.lastEditArgs.content, 'Updated message')
    assert.equal(state.lastEditArgs.expectedSenderType, 'CUSTOMER')

    const adminRes = await request(`/api/dashboard/conversations/${convId}/messages/${msgId}`, {
        userId: 'admin-1',
        role: 'sales_support_manager',
        body: { content: 'Admin edit', expected_edited_at: '2026-12-01T12:00:00.000Z' },
    })
    assert.equal(adminRes.status, 200)
    assert.equal(state.lastEditArgs.expectedSenderType, 'ADMIN')
    assert.equal(state.lastEditArgs.actorId, 'admin-1')
})

test('409 domain conflicts propagate exact code to HTTP response', async () => {
    for (const code of ['CONVERSATION_CLOSED', 'MESSAGE_EDIT_WINDOW_EXPIRED', 'MESSAGE_EDIT_CONFLICT']) {
        reset()
        const err = new Error(`Conflict: ${code}`)
        err.status = 409
        err.code = code
        state.editError = err

        const res = await request(`/api/conversations/${convId}/messages/${msgId}`, {
            userId: 'cust-1',
            role: 'customer',
            body: { content: 'Updated', expected_edited_at: null },
        })
        assert.equal(res.status, 409)
        assert.equal(res.json.code, code)
    }
})

test('GET messages supports editedSince and returns edit sync metadata', async () => {
    reset()
    state.editedRows = [{ id: msgId, content: 'Synced edit', edited_at: '2026-12-01T12:00:01.000Z' }]
    const res = await request(
        `/api/conversations/${convId}/messages?limit=30&editedSince=2026-12-01T12:00:00.000Z`,
        { method: 'GET', userId: 'cust-1', role: 'customer' }
    )
    assert.equal(res.status, 200)
    assert.equal(res.json.data.editedMessages.length, 1)
    assert.equal(res.json.data.hasMoreEdits, false)
    assert.equal(res.json.data.nextEditCursor, null)
    assert.equal(res.json.data.serverTime, '2026-12-01T12:00:05.000Z')
})

test('adminEditMessageLimiterKeyGenerator keys by userId when authenticated and falls back to IP when unauthenticated', () => {
    const authKey = adminEditMessageLimiterKeyGenerator({
        user: { userId: 'admin-42' },
        socket: { remoteAddress: '127.0.0.1' },
        headers: {},
    })
    assert.equal(authKey, 'user:admin-42')

    const fallbackKey = adminEditMessageLimiterKeyGenerator({
        socket: { remoteAddress: '203.0.113.10' },
        headers: {},
    })
    assert.equal(fallbackKey, '203.0.113.10')
})

test('admin edit rate limiter isolates 60-request quotas per admin userId on the same IP', async () => {
    reset()
    const adminA = `admin-quota-a-${randomUUID()}`
    const adminB = `admin-quota-b-${randomUUID()}`

    // Admin A consumes all 60 allowed edit requests from 127.0.0.1
    for (let i = 0; i < 60; i += 1) {
        const res = await request(`/api/dashboard/conversations/${convId}/messages/${msgId}`, {
            userId: adminA,
            role: 'sales_support_manager',
            body: { content: `Admin A edit ${i}`, expected_edited_at: null },
        })
        assert.equal(res.status, 200, `Expected 200 on Admin A request ${i + 1}, got ${res.status}`)
    }

    // Admin A's 61st request hits 429
    const limitedA = await request(`/api/dashboard/conversations/${convId}/messages/${msgId}`, {
        userId: adminA,
        role: 'sales_support_manager',
        body: { content: 'Admin A over limit', expected_edited_at: null },
    })
    assert.equal(limitedA.status, 429)
    assert.equal(limitedA.json.message, 'Too many message edits. Please slow down.')

    // Admin B from the exact same IP still has a full independent quota
    const allowedB = await request(`/api/dashboard/conversations/${convId}/messages/${msgId}`, {
        userId: adminB,
        role: 'super_admin',
        body: { content: 'Admin B independent quota', expected_edited_at: null },
    })
    assert.equal(allowedB.status, 200)
    assert.equal(allowedB.json.success, true)
})

test.after(() => {
    server.close()
})
