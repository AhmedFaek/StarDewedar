import prisma from '../../utils/prisma.js'

/* ─── Product shape for message payloads ─────────────────────────────────── */

const PRODUCT_SELECT = {
    id: true,
    name_en: true,
    name_ar: true,
    description_en: true,
    description_ar: true,
    price: true,
    images: { take: 1, select: { image_url: true } },
    category: { select: { name_en: true, name_ar: true } },
}

/* ─── Conversation repo ───────────────────────────────────────────────────── */

export const create = (customerId, subject) =>
    prisma.conversation.create({
        data: { customer_id: customerId, subject, status: 'OPEN' },
    })

export const findAllByCustomer = (customerId, { take, skip }) =>
    prisma.conversation.findMany({
        where: { customer_id: customerId },
        orderBy: { last_message_at: 'desc' },
        take,
        skip,
        select: {
            id: true,
            subject: true,
            status: true,
            last_message_at: true,
            last_message_sender_type: true,
            created_at: true,
            updated_at: true,
        },
    })

export const countByCustomer = (customerId) =>
    prisma.conversation.count({ where: { customer_id: customerId } })

export const findByIdForCustomer = (id, customerId) =>
    prisma.conversation.findFirst({
        where: { id, customer_id: customerId },
        select: {
            id: true,
            subject: true,
            status: true,
            last_message_at: true,
            last_message_sender_type: true,
            customer_last_seen_at: true,
            created_at: true,
            updated_at: true,
        },
    })

export const updateStatus = (id, status) =>
    prisma.conversation.update({
        where: { id },
        data: { status, updated_at: new Date() },
    })

export const closeConversationAtomically = async (conversationId, { customerId = null } = {}, { database } = {}) => {
    const client = database || prisma

    return client.$transaction(async (tx) => {
        const rows = await tx.$queryRaw`
            SELECT "id", "customer_id", "status"
            FROM "Conversation"
            WHERE "id" = ${conversationId}
            FOR UPDATE
        `
        const conversation = rows[0]

        if (!conversation || (customerId && conversation.customer_id !== customerId)) {
            const err = new Error('Conversation not found')
            err.status = 404
            throw err
        }

        if (conversation.status === 'CLOSED') {
            const err = new Error('Conversation is already closed')
            err.status = 409
            throw err
        }

        const updatedRows = await tx.$queryRaw`
            UPDATE "Conversation"
            SET "status" = 'CLOSED',
                "updated_at" = (clock_timestamp() AT TIME ZONE 'UTC')
            WHERE "id" = ${conversationId}
            RETURNING "id", "customer_id", "subject", "status",
                      "last_message_at", "last_message_sender_type",
                      "customer_last_seen_at", "created_at", "updated_at"
        `

        return updatedRows[0]
    }, {
        maxWait: 5000,
        timeout: 10000,
    })
}

export const updateLastMessage = (id, senderType, messageAt = new Date()) =>
    prisma.conversation.update({
        where: { id },
        data: {
            last_message_at: messageAt,
            last_message_sender_type: senderType,
            updated_at: new Date(),
        },
    })

export const updateStatusAndLastMessage = (id, status, senderType) =>
    prisma.conversation.update({
        where: { id },
        data: {
            status,
            last_message_at: new Date(),
            last_message_sender_type: senderType,
            updated_at: new Date(),
        },
    })

/* --- Customer seen-tracking for admin replies ----------------------------- */

// OPEN conversations whose last message is from ADMIN. Whether each is actually
// unseen is decided in the service (Prisma cannot compare two columns).
export const findAdminLastOpenByCustomer = (customerId) =>
    prisma.conversation.findMany({
        where: {
            customer_id: customerId,
            status: 'OPEN',
            last_message_sender_type: 'ADMIN',
            last_message_at: { not: null },
        },
        orderBy: { last_message_at: 'desc' },
        select: {
            id: true,
            subject: true,
            last_message_at: true,
            customer_last_seen_at: true,
        },
    })

// Advance the seen boundary monotonically; never moves it backwards.
export const markCustomerSeen = (id, seenAt) =>
    prisma.conversation.updateMany({
        where: {
            id,
            OR: [
                { customer_last_seen_at: null },
                { customer_last_seen_at: { lt: seenAt } },
            ],
        },
        data: { customer_last_seen_at: seenAt },
    })
/* ─── Admin-only conversation repo ───────────────────────────────────────── */

export const findAll = ({ take, skip, status, lastSender, search }) => {
    const where = {}
    if (status) where.status = status
    if (lastSender) where.last_message_sender_type = lastSender
    if (search) {
        where.OR = [
            { subject: { contains: search, mode: 'insensitive' } },
            { customer: { name: { contains: search, mode: 'insensitive' } } },
            { customer: { email: { contains: search, mode: 'insensitive' } } },
        ]
    }

    return prisma.conversation.findMany({
        where,
        orderBy: { last_message_at: 'desc' },
        take,
        skip,
        select: {
            id: true,
            subject: true,
            status: true,
            last_message_at: true,
            last_message_sender_type: true,
            created_at: true,
            updated_at: true,
            customer: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                    company_name: true,
                },
            },
        },
    })
}

export const countAll = ({ status, lastSender, search }) => {
    const where = {}
    if (status) where.status = status
    if (lastSender) where.last_message_sender_type = lastSender
    if (search) {
        where.OR = [
            { subject: { contains: search, mode: 'insensitive' } },
            { customer: { name: { contains: search, mode: 'insensitive' } } },
            { customer: { email: { contains: search, mode: 'insensitive' } } },
        ]
    }
    return prisma.conversation.count({ where })
}

export const findById = (id) =>
    prisma.conversation.findUnique({
        where: { id },
        select: {
            id: true,
            subject: true,
            status: true,
            last_message_at: true,
            last_message_sender_type: true,
            created_at: true,
            updated_at: true,
            customer: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                    company_name: true,
                },
            },
        },
    })

/* ─── Message repo ────────────────────────────────────────────────────────── */

export const createMessage = (conversationId, senderType, senderId, messageType, content, productId) =>
    prisma.message.create({
        data: {
            conversation_id: conversationId,
            sender_type: senderType,
            sender_id: senderId || null,
            message_type: messageType,
            content: content || null,
            product_id: productId || null,
        },
        include: {
            product: productId
                ? { select: PRODUCT_SELECT }
                : false,
        },
    })

export const findMessages = (conversationId, { take, cursor }) => {
    const args = {
        where: { conversation_id: conversationId },
        orderBy: { created_at: 'desc' },
        take: take + 1, // fetch one extra to detect if there's a next page
        include: {
            product: { select: PRODUCT_SELECT },
        },
    }

    if (cursor) {
        args.cursor = { id: cursor }
        args.skip = 1 // skip the cursor row itself
    }

    return prisma.message.findMany(args)
}

export const validateProductExists = (productId) =>
    prisma.product.findUnique({
        where: { id: productId },
        select: { id: true },
    })

export const validateConversationExists = (id) =>
    prisma.conversation.findUnique({
        where: { id },
        select: { id: true, customer_id: true, status: true },
    })

/* ─── Transaction: create conversation + first message ───────────────────── */

export const createConversationWithMessage = async (customerId, subject, messageType, content, productId) =>
    prisma.$transaction(async (tx) => {
        const conversation = await tx.conversation.create({
            data: {
                customer_id: customerId,
                subject,
                status: 'OPEN',
                last_message_at: new Date(),
                last_message_sender_type: 'CUSTOMER',
            },
        })

        const message = await tx.message.create({
            data: {
                conversation_id: conversation.id,
                sender_type: 'CUSTOMER',
                sender_id: customerId,
                message_type: messageType,
                content: content || null,
                product_id: productId || null,
            },
            include: {
                product: productId
                    ? { select: PRODUCT_SELECT }
                    : false,
            },
        })

        return { conversation, message }
    })

/* ─── Atomic message edit & polling edit sync ─────────────────────────────── */

export const getDbServerTime = async ({ database } = {}) => {
    const client = database || prisma
    const rows = await client.$queryRaw`
        SELECT date_trunc('milliseconds', clock_timestamp() AT TIME ZONE 'UTC') AS "now"
    `
    return rows[0]?.now ? new Date(rows[0].now) : new Date()
}

export const findEditedMessages = async (conversationId, { since, sinceId = null, take = 100 }, { database } = {}) => {
    const client = database || prisma

    if (sinceId) {
        return client.$queryRaw`
            SELECT "id", "content", "edited_at"
            FROM "Message"
            WHERE "conversation_id" = ${conversationId}
              AND "edited_at" IS NOT NULL
              AND (
                "edited_at" > ${since}
                OR ("edited_at" = ${since} AND "id" > ${sinceId})
              )
            ORDER BY "edited_at" ASC, "id" ASC
            LIMIT ${take + 1}
        `
    }

    return client.$queryRaw`
        SELECT "id", "content", "edited_at"
        FROM "Message"
        WHERE "conversation_id" = ${conversationId}
          AND "edited_at" IS NOT NULL
          AND "edited_at" >= ${since}
        ORDER BY "edited_at" ASC, "id" ASC
        LIMIT ${take + 1}
    `
}

export const editMessageAtomically = async (
    { conversationId, messageId, expectedSenderType, actorId, content, expectedEditedAt },
    { database } = {}
) => {
    const client = database || prisma

    return client.$transaction(async (tx) => {
        // 1. Lock Conversation row FIRST (FOR SHARE) to serialize against concurrent close (FOR UPDATE)
        const convRows = await tx.$queryRaw`
            SELECT "id", "customer_id", "status"
            FROM "Conversation"
            WHERE "id" = ${conversationId}
            FOR SHARE
        `
        const conversation = convRows[0]

        if (!conversation || (expectedSenderType === 'CUSTOMER' && conversation.customer_id !== actorId)) {
            const err = new Error('Conversation not found')
            err.status = 404
            throw err
        }

        // 2. Lock Message row SECOND (FOR UPDATE) and evaluate DB clock deadline in UTC
        const msgRows = await tx.$queryRaw`
            SELECT "id", "conversation_id", "sender_type", "sender_id",
                   "message_type", "content", "product_id", "created_at", "edited_at",
                   ((clock_timestamp() AT TIME ZONE 'UTC') < "created_at" + INTERVAL '15 minutes') AS "within_edit_window"
            FROM "Message"
            WHERE "id" = ${messageId}
            FOR UPDATE
        `
        const message = msgRows[0]

        if (!message || message.conversation_id !== conversationId) {
            const err = new Error('Message not found')
            err.status = 404
            throw err
        }

        if (message.message_type !== 'TEXT' || message.sender_type === 'SYSTEM') {
            const err = new Error('Only text messages can be edited')
            err.status = 400
            err.code = 'MESSAGE_NOT_EDITABLE'
            throw err
        }

        if (message.sender_type !== expectedSenderType || message.sender_id !== actorId) {
            const err = new Error('You can only edit your own messages')
            err.status = 403
            err.code = 'MESSAGE_EDIT_FORBIDDEN'
            throw err
        }

        if (conversation.status === 'CLOSED') {
            const err = new Error('Cannot edit messages in a closed conversation')
            err.status = 409
            err.code = 'CONVERSATION_CLOSED'
            throw err
        }

        if (!message.within_edit_window) {
            const err = new Error('Messages can only be edited within 15 minutes of sending')
            err.status = 409
            err.code = 'MESSAGE_EDIT_WINDOW_EXPIRED'
            throw err
        }

        const currentEditedAtIso = message.edited_at ? new Date(message.edited_at).toISOString() : null
        const expectedEditedAtIso = expectedEditedAt === null ? null : new Date(expectedEditedAt).toISOString()

        if (currentEditedAtIso !== expectedEditedAtIso) {
            const err = new Error('This message was modified elsewhere. Please refresh and try again.')
            err.status = 409
            err.code = 'MESSAGE_EDIT_CONFLICT'
            throw err
        }

        // No-op: content unchanged after trimming -> return existing message without mutating edited_at
        if (message.content === content) {
            const { within_edit_window: _within, ...cleanMessage } = message
            return { ...cleanMessage, product: null }
        }

        // 3. Atomic DB-time-guarded UPDATE with single UTC clock_timestamp() capture and monotonic edited_at
        const updatedRows = await tx.$queryRaw`
            WITH ts AS (
                SELECT (clock_timestamp() AT TIME ZONE 'UTC') AS raw_now
            )
            UPDATE "Message" m
            SET "content" = ${content},
                "edited_at" = CASE
                    WHEN m."edited_at" IS NULL
                        THEN date_trunc('milliseconds', ts.raw_now)
                    WHEN date_trunc('milliseconds', ts.raw_now) <= m."edited_at"
                        THEN m."edited_at" + INTERVAL '1 millisecond'
                    ELSE date_trunc('milliseconds', ts.raw_now)
                END
            FROM ts
            WHERE m."id" = ${messageId}
              AND m."conversation_id" = ${conversationId}
              AND m."sender_type" = ${expectedSenderType}
              AND m."sender_id" = ${actorId}
              AND m."message_type" = 'TEXT'
              AND ts.raw_now < m."created_at" + INTERVAL '15 minutes'
            RETURNING m."id", m."conversation_id", m."sender_type", m."sender_id",
                      m."message_type", m."content", m."product_id", m."created_at", m."edited_at"
        `

        if (!updatedRows[0]) {
            const err = new Error('Messages can only be edited within 15 minutes of sending')
            err.status = 409
            err.code = 'MESSAGE_EDIT_WINDOW_EXPIRED'
            throw err
        }

        return { ...updatedRows[0], product: null }
    }, {
        maxWait: 5000,
        timeout: 10000,
    })
}
