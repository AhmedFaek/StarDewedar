import * as repo from './conversation.repository.js'
import { editSyncQuerySchema } from './conversation.validation.js'
import { safeErrorDetails } from '../../utils/safeError.js'
import { getPaginationParams } from '../../utils/pagination.js'

const MSG_LIMIT = 30 // messages per page
const EDIT_SYNC_LIMIT = 100 // edited messages per sync batch
const EDIT_SYNC_OVERLAP_MS = 2000 // 2-second overlap to absorb MVCC commit lag & boundary equality
const UNSEEN_REPLIES_LIMIT = 10

/* ─── Customer: Conversations ─────────────────────────────────────────────── */

export const createConversation = async (customerId, data) => {
    const { subject, content, message_type: messageType, product_id: productId } = data

    // Validate product exists if sharing one
    if (productId) {
        const product = await repo.validateProductExists(productId)
        if (!product) {
            const err = new Error('Product not found')
            err.status = 404
            throw err
        }
    }

    const { conversation, message } = await repo.createConversationWithMessage(
        customerId,
        subject,
        messageType || 'TEXT',
        content,
        productId || null
    )

    return { conversation, message }
}

export const getMyConversations = async (customerId, query) => {
    const { take, skip, page, limit } = getPaginationParams(query, 15, 50)
    const [conversations, total] = await Promise.all([
        repo.findAllByCustomer(customerId, { take, skip }),
        repo.countByCustomer(customerId),
    ])
    return { conversations, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } }
}

export const getMyConversationById = async (customerId, conversationId) => {
    const conversation = await repo.findByIdForCustomer(conversationId, customerId)
    if (!conversation) {
        const err = new Error('Conversation not found')
        err.status = 404
        throw err
    }
    return conversation
}

export const getMyMessages = async (customerId, conversationId, query) => {
    // Ownership check & fetch authoritative conversation status
    const conversation = await repo.findByIdForCustomer(conversationId, customerId)
    if (!conversation) {
        const err = new Error('Conversation not found')
        err.status = 404
        throw err
    }

    const page = await _getMessagePage(conversationId, query)

    // Mark the newest ADMIN message actually included in this response as seen.
    // The boundary is that message's own timestamp (never the current time), so an
    // admin reply that arrives after this read stays unseen.
    await _markReturnedAdminReplySeen(conversation, page.messages)

    const { customer_last_seen_at: _seenAt, ...publicConversation } = conversation

    return {
        ...page,
        conversation: publicConversation,
    }
}

export const getMyUnseenReplies = async (customerId) => {
    const candidates = await repo.findAdminLastOpenByCustomer(customerId)
    return candidates
        .filter((c) => c.last_message_at && (
            !c.customer_last_seen_at || c.last_message_at > c.customer_last_seen_at
        ))
        .slice(0, UNSEEN_REPLIES_LIMIT)
        .map(({ id, subject, last_message_at }) => ({ id, subject, last_message_at }))
}

export const sendMessage = async (customerId, conversationId, data) => {
    const { message_type: messageType, content, product_id: productId } = data

    // Ownership check
    const conversation = await repo.validateConversationExists(conversationId)
    if (!conversation || conversation.customer_id !== customerId) {
        const err = new Error('Conversation not found')
        err.status = 404
        throw err
    }

    // Validate product exists if sharing one
    if (productId) {
        const product = await repo.validateProductExists(productId)
        if (!product) {
            const err = new Error('Product not found')
            err.status = 404
            throw err
        }
    }

    const isClosed = conversation.status === 'CLOSED'

    const message = await repo.createMessage(
        conversationId,
        'CUSTOMER',
        customerId,
        messageType || 'TEXT',
        content || null,
        productId || null
    )

    if (isClosed) {
        await repo.updateStatusAndLastMessage(conversationId, 'OPEN', 'CUSTOMER')
    } else {
        await repo.updateLastMessage(conversationId, 'CUSTOMER')
    }

    return message
}

export const editMessage = async (customerId, conversationId, messageId, data) => {
    return repo.editMessageAtomically({
        conversationId,
        messageId,
        expectedSenderType: 'CUSTOMER',
        actorId: customerId,
        content: data.content,
        expectedEditedAt: data.expected_edited_at,
    })
}

export const closeConversation = async (customerId, conversationId) => {
    return repo.closeConversationAtomically(conversationId, { customerId })
}

export const reopenConversation = async (customerId, conversationId) => {
    const conversation = await repo.validateConversationExists(conversationId)
    if (!conversation || conversation.customer_id !== customerId) {
        const err = new Error('Conversation not found')
        err.status = 404
        throw err
    }
    if (conversation.status === 'OPEN') {
        const err = new Error('Conversation is already open')
        err.status = 409
        throw err
    }
    return repo.updateStatus(conversationId, 'OPEN')
}

/* ─── Admin: Conversations ────────────────────────────────────────────────── */

export const adminGetConversations = async (query) => {
    const { take, skip, page, limit } = getPaginationParams(query, 20, 100)
    const { status, search, awaiting } = query

    const isAwaiting = awaiting === 'true' || status?.toUpperCase() === 'AWAITING'
    const statusFilter = isAwaiting
        ? 'OPEN'
        : (status && ['OPEN', 'CLOSED'].includes(status.toUpperCase()) ? status.toUpperCase() : undefined)

    const lastSenderFilter = isAwaiting ? 'CUSTOMER' : undefined

    const [conversations, total] = await Promise.all([
        repo.findAll({ take, skip, status: statusFilter, lastSender: lastSenderFilter, search }),
        repo.countAll({ status: statusFilter, lastSender: lastSenderFilter, search }),
    ])

    return { conversations, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } }
}

export const adminGetConversationById = async (conversationId) => {
    const conversation = await repo.findById(conversationId)
    if (!conversation) {
        const err = new Error('Conversation not found')
        err.status = 404
        throw err
    }
    return conversation
}

export const adminGetMessages = async (conversationId, query) => {
    const page = await _getMessagePage(conversationId, query)
    let conversation = await repo.findById(conversationId)
    if (!conversation) {
        const err = new Error('Conversation not found')
        err.status = 404
        throw err
    }

    // Safety check: Keep the backend as the source of truth.
    // If polling detects that the newest customer message arrived around or after the conversation was closed,
    // automatically reopen it in the database and return the updated conversation.
    const latestMessage = page.messages?.[0]
    if (
        conversation.status === 'CLOSED' &&
        latestMessage?.sender_type === 'CUSTOMER' &&
        new Date(latestMessage.created_at).getTime() >= new Date(conversation.updated_at).getTime() - 2000
    ) {
        await repo.updateStatus(conversationId, 'OPEN')
        conversation = await repo.findById(conversationId)
    }

    return {
        ...page,
        conversation,
    }
}

export const adminSendMessage = async (adminId, conversationId, data) => {
    const { message_type: messageType, content, product_id: productId } = data

    const conversation = await repo.validateConversationExists(conversationId)
    if (!conversation) {
        const err = new Error('Conversation not found')
        err.status = 404
        throw err
    }

    if (conversation.status === 'CLOSED') {
        const err = new Error('Cannot reply to a closed conversation. Reopen it first.')
        err.status = 409
        throw err
    }

    if (productId) {
        const product = await repo.validateProductExists(productId)
        if (!product) {
            const err = new Error('Product not found')
            err.status = 404
            throw err
        }
    }

    const message = await repo.createMessage(
        conversationId,
        'ADMIN',
        adminId,
        messageType || 'TEXT',
        content || null,
        productId || null
    )

    // Keep last_message_at identical to the message timestamp so the customer's
    // seen boundary (a message timestamp) compares exactly against it.
    await repo.updateLastMessage(conversationId, 'ADMIN', message.created_at)

    return message
}

export const adminEditMessage = async (adminId, conversationId, messageId, data) => {
    return repo.editMessageAtomically({
        conversationId,
        messageId,
        expectedSenderType: 'ADMIN',
        actorId: adminId,
        content: data.content,
        expectedEditedAt: data.expected_edited_at,
    })
}

export const adminCloseConversation = async (conversationId) => {
    return repo.closeConversationAtomically(conversationId)
}

export const adminReopenConversation = async (conversationId) => {
    const conversation = await repo.validateConversationExists(conversationId)
    if (!conversation) {
        const err = new Error('Conversation not found')
        err.status = 404
        throw err
    }
    if (conversation.status === 'OPEN') {
        const err = new Error('Conversation is already open')
        err.status = 409
        throw err
    }
    return repo.updateStatus(conversationId, 'OPEN')
}

/* ─── Shared: cursor-based message pagination ─────────────────────────────── */

async function _markReturnedAdminReplySeen(conversation, messages) {
    // messages are newest-first
    const latestAdmin = messages?.find((m) => m.sender_type === 'ADMIN')
    if (!latestAdmin) return

    const seenAt = new Date(latestAdmin.created_at)
    const current = conversation.customer_last_seen_at
    if (current && new Date(current).getTime() >= seenAt.getTime()) return

    try {
        await repo.markCustomerSeen(conversation.id, seenAt)
    } catch (err) {
        // Seen-tracking must never break chat retrieval
        console.error('Failed to mark admin reply as seen:', safeErrorDetails(err))
    }
}

async function _getMessagePage(conversationId, query = {}) {
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || MSG_LIMIT))
    const cursor = query.cursor || undefined

    // Validate optional edit-sync polling parameters
    let editedSince = undefined
    let editedSinceId = undefined
    if (query.editedSince !== undefined || query.editedSinceId !== undefined) {
        const parsed = editSyncQuerySchema.safeParse({
            editedSince: query.editedSince,
            editedSinceId: query.editedSinceId,
        })
        if (!parsed.success) {
            const err = new Error(parsed.error.issues[0]?.message || 'Invalid edit sync query parameters')
            err.status = 400
            err.code = 'VALIDATION_ERROR'
            throw err
        }
        editedSince = parsed.data.editedSince
        editedSinceId = parsed.data.editedSinceId
    }

    // Capture DB server watermark BEFORE querying edits so no concurrently committed edit is skipped
    const serverTime = typeof repo.getDbServerTime === 'function'
        ? await repo.getDbServerTime()
        : new Date()

    const rows = await repo.findMessages(conversationId, { take: limit, cursor })

    // rows are DESC — detect if more exist
    const hasMore = rows.length > limit
    const messages = hasMore ? rows.slice(0, limit) : rows

    // nextCursor is the LAST (oldest) item in this page
    const nextCursor = hasMore ? messages[messages.length - 1]?.id : null

    let editedMessages = []
    let hasMoreEdits = false
    let nextEditCursor = null

    if (editedSince && !cursor && typeof repo.findEditedMessages === 'function') {
        const sinceDate = new Date(editedSince)
        const querySince = editedSinceId
            ? sinceDate
            : new Date(sinceDate.getTime() - EDIT_SYNC_OVERLAP_MS)

        const editRows = await repo.findEditedMessages(conversationId, {
            since: querySince,
            sinceId: editedSinceId || null,
            take: EDIT_SYNC_LIMIT,
        })

        hasMoreEdits = editRows.length > EDIT_SYNC_LIMIT
        editedMessages = hasMoreEdits ? editRows.slice(0, EDIT_SYNC_LIMIT) : editRows

        if (hasMoreEdits) {
            const last = editedMessages[editedMessages.length - 1]
            nextEditCursor = {
                editedAt: last.edited_at instanceof Date
                    ? last.edited_at.toISOString()
                    : new Date(last.edited_at).toISOString(),
                id: last.id,
            }
        }
    }

    return {
        messages,           // newest first — frontend should reverse for display
        nextCursor,
        hasMore,
        editedMessages,
        hasMoreEdits,
        nextEditCursor,
        serverTime: serverTime instanceof Date ? serverTime.toISOString() : new Date(serverTime).toISOString(),
    }
}
