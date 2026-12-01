import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'

const disposableDatabaseUrl = process.env.CONVERSATION_EDIT_TEST_DATABASE_URL

test('PostgreSQL message editing: DB-time deadline, row locking, monotonic edited_at, and >100 edit sync', {
    skip: !disposableDatabaseUrl
        ? 'Set CONVERSATION_EDIT_TEST_DATABASE_URL and CONVERSATION_EDIT_TEST_DATABASE_DISPOSABLE=true for an explicitly disposable PostgreSQL database.'
        : false,
}, async () => {
    assert.equal(process.env.CONVERSATION_EDIT_TEST_DATABASE_DISPOSABLE, 'true')

    const databaseUrl = new URL(disposableDatabaseUrl)
    const databaseName = decodeURIComponent(databaseUrl.pathname.slice(1))
    assert.doesNotMatch(databaseName, /^(stardewedar_db|stardewedar_managed_copy_9802)$/i)
    assert.match(
        databaseName,
        /(test|disposable|integration)/i,
        'Disposable test database name must identify it as a test, disposable, or integration database'
    )

    const pool = new Pool({ connectionString: disposableDatabaseUrl })
    const database = new PrismaClient({ adapter: new PrismaPg(pool) })

    const {
        editMessageAtomically,
        closeConversationAtomically,
        findEditedMessages,
        getDbServerTime,
    } = await import('../src/modules/conversations/conversation.repository.js')

    const suffix = randomUUID()
    const createdUserIds = []
    const createdConvIds = []

    const createUser = async (role) => {
        const user = await database.user.create({
            data: {
                name: `${role}-${suffix.slice(0, 6)}`,
                email: `${role}-${randomUUID()}@example.invalid`,
                password: 'hashed-test-password',
                role,
                email_verified: true,
            },
            select: { id: true },
        })
        createdUserIds.push(user.id)
        return user.id
    }

    const createConv = async (customerId, status = 'OPEN') => {
        const conv = await database.conversation.create({
            data: {
                customer_id: customerId,
                subject: `Test Conv ${suffix.slice(0, 6)}`,
                status,
            },
            select: { id: true },
        })
        createdConvIds.push(conv.id)
        return conv.id
    }

    const createMsg = async (conversationId, overrides = {}) => {
        return database.message.create({
            data: {
                conversation_id: conversationId,
                sender_type: 'CUSTOMER',
                sender_id: null,
                message_type: 'TEXT',
                content: 'Original content',
                ...overrides,
            },
        })
    }

    try {
        const customer1 = await createUser('customer')
        const customer2 = await createUser('customer')
        const admin1 = await createUser('sales_support_manager')
        const superAdmin = await createUser('super_admin')

        const conv1 = await createConv(customer1, 'OPEN')
        const conv2 = await createConv(customer2, 'OPEN')

        // 1. Ownership, message type, conversation mismatch, no-op
        const custMsg = await createMsg(conv1, { sender_type: 'CUSTOMER', sender_id: customer1, content: 'Hello' })
        const adminMsg = await createMsg(conv1, { sender_type: 'ADMIN', sender_id: admin1, content: 'Admin reply' })
        const systemMsg = await createMsg(conv1, { sender_type: 'SYSTEM', sender_id: null, content: 'System note' })
        const productMsg = await createMsg(conv1, { sender_type: 'CUSTOMER', sender_id: customer1, message_type: 'PRODUCT', content: null })

        // No-op preserves edited_at = null
        const noOp = await editMessageAtomically({
            conversationId: conv1,
            messageId: custMsg.id,
            expectedSenderType: 'CUSTOMER',
            actorId: customer1,
            content: 'Hello',
            expectedEditedAt: null,
        }, { database })
        assert.equal(noOp.edited_at, null)

        // Cross-customer / cross-role / peer-admin (including super_admin) / SYSTEM / PRODUCT / mismatch
        await assert.rejects(
            () => editMessageAtomically({
                conversationId: conv1, messageId: custMsg.id, expectedSenderType: 'CUSTOMER',
                actorId: customer2, content: 'Hack', expectedEditedAt: null,
            }, { database }),
            (e) => e.status === 404
        )
        await assert.rejects(
            () => editMessageAtomically({
                conversationId: conv1, messageId: adminMsg.id, expectedSenderType: 'CUSTOMER',
                actorId: customer1, content: 'Hack', expectedEditedAt: null,
            }, { database }),
            (e) => e.status === 403 && e.code === 'MESSAGE_EDIT_FORBIDDEN'
        )
        await assert.rejects(
            () => editMessageAtomically({
                conversationId: conv1, messageId: custMsg.id, expectedSenderType: 'ADMIN',
                actorId: admin1, content: 'Hack', expectedEditedAt: null,
            }, { database }),
            (e) => e.status === 403 && e.code === 'MESSAGE_EDIT_FORBIDDEN'
        )
        await assert.rejects(
            () => editMessageAtomically({
                conversationId: conv1, messageId: adminMsg.id, expectedSenderType: 'ADMIN',
                actorId: superAdmin, content: 'Peer admin edit', expectedEditedAt: null,
            }, { database }),
            (e) => e.status === 403 && e.code === 'MESSAGE_EDIT_FORBIDDEN'
        )
        await assert.rejects(
            () => editMessageAtomically({
                conversationId: conv1, messageId: systemMsg.id, expectedSenderType: 'ADMIN',
                actorId: admin1, content: 'Edit sys', expectedEditedAt: null,
            }, { database }),
            (e) => e.status === 400 && e.code === 'MESSAGE_NOT_EDITABLE'
        )
        await assert.rejects(
            () => editMessageAtomically({
                conversationId: conv1, messageId: productMsg.id, expectedSenderType: 'CUSTOMER',
                actorId: customer1, content: 'Edit prod', expectedEditedAt: null,
            }, { database }),
            (e) => e.status === 400 && e.code === 'MESSAGE_NOT_EDITABLE'
        )
        await assert.rejects(
            () => editMessageAtomically({
                conversationId: conv2, messageId: custMsg.id, expectedSenderType: 'CUSTOMER',
                actorId: customer2, content: 'Wrong conv', expectedEditedAt: null,
            }, { database }),
            (e) => e.status === 404
        )

        // 2. Rapid sequential edits produce strictly increasing millisecond edited_at & preserve created_at
        const edit1 = await editMessageAtomically({
            conversationId: conv1, messageId: custMsg.id, expectedSenderType: 'CUSTOMER',
            actorId: customer1, content: 'Edit 1', expectedEditedAt: null,
        }, { database })
        assert.ok(edit1.edited_at instanceof Date)
        assert.equal(edit1.created_at.toISOString(), custMsg.created_at.toISOString())

        const edit2 = await editMessageAtomically({
            conversationId: conv1, messageId: custMsg.id, expectedSenderType: 'CUSTOMER',
            actorId: customer1, content: 'Edit 2', expectedEditedAt: edit1.edited_at.toISOString(),
        }, { database })
        assert.ok(edit2.edited_at.getTime() > edit1.edited_at.getTime(),
            `Expected strictly increasing edited_at: ${edit2.edited_at.toISOString()} > ${edit1.edited_at.toISOString()}`)
        assert.equal(edit2.created_at.toISOString(), custMsg.created_at.toISOString())

        // 3. Concurrent edits with identical expected_edited_at -> 1 succeeds, 1 fails with MESSAGE_EDIT_CONFLICT
        const [concA, concB] = await Promise.allSettled([
            editMessageAtomically({
                conversationId: conv1, messageId: custMsg.id, expectedSenderType: 'CUSTOMER',
                actorId: customer1, content: 'Concurrent A', expectedEditedAt: edit2.edited_at.toISOString(),
            }, { database }),
            editMessageAtomically({
                conversationId: conv1, messageId: custMsg.id, expectedSenderType: 'CUSTOMER',
                actorId: customer1, content: 'Concurrent B', expectedEditedAt: edit2.edited_at.toISOString(),
            }, { database }),
        ])
        const fulfilled = [concA, concB].filter((r) => r.status === 'fulfilled')
        const rejected = [concA, concB].filter((r) => r.status === 'rejected')
        assert.equal(fulfilled.length, 1)
        assert.equal(rejected.length, 1)
        assert.equal(rejected[0].reason.status, 409)
        assert.equal(rejected[0].reason.code, 'MESSAGE_EDIT_CONFLICT')

        // 4. Exact 15-minute DB-time boundary & delayed request past deadline
        const exactBoundaryMsg = await createMsg(conv1, { sender_type: 'CUSTOMER', sender_id: customer1 })
        await database.$executeRaw`
            UPDATE "Message"
            SET "created_at" = (clock_timestamp() AT TIME ZONE 'UTC') - INTERVAL '15 minutes'
            WHERE "id" = ${exactBoundaryMsg.id}
        `
        await assert.rejects(
            () => editMessageAtomically({
                conversationId: conv1, messageId: exactBoundaryMsg.id, expectedSenderType: 'CUSTOMER',
                actorId: customer1, content: 'Too late exact', expectedEditedAt: null,
            }, { database }),
            (e) => e.status === 409 && e.code === 'MESSAGE_EDIT_WINDOW_EXPIRED'
        )

        // Delayed request: message starts with 200ms left, another tx locks it for 350ms so clock_timestamp() crosses 15m
        const delayedMsg = await createMsg(conv1, { sender_type: 'CUSTOMER', sender_id: customer1 })
        await database.$executeRaw`
            UPDATE "Message"
            SET "created_at" = (clock_timestamp() AT TIME ZONE 'UTC') - INTERVAL '14 minutes 59 seconds 800 milliseconds'
            WHERE "id" = ${delayedMsg.id}
        `
        let releaseLock
        const lockAcquired = new Promise((resolve) => {
            database.$transaction(async (tx) => {
                await tx.$queryRaw`SELECT "id" FROM "Message" WHERE "id" = ${delayedMsg.id} FOR UPDATE`
                resolve()
                await new Promise((r) => { releaseLock = r })
            })
        })
        await lockAcquired
        const delayedEditPromise = editMessageAtomically({
            conversationId: conv1, messageId: delayedMsg.id, expectedSenderType: 'CUSTOMER',
            actorId: customer1, content: 'Delayed edit', expectedEditedAt: null,
        }, { database })
        await new Promise((r) => setTimeout(r, 400))
        releaseLock()
        await assert.rejects(
            () => delayedEditPromise,
            (e) => e.status === 409 && e.code === 'MESSAGE_EDIT_WINDOW_EXPIRED'
        )

        // 5. Concurrent close vs. edit serialization
        const raceConv = await createConv(customer1, 'OPEN')
        const raceMsg = await createMsg(raceConv, { sender_type: 'CUSTOMER', sender_id: customer1, content: 'Before close' })
        const [closeOutcome, editOutcome] = await Promise.allSettled([
            closeConversationAtomically(raceConv, { customerId: customer1 }, { database }),
            editMessageAtomically({
                conversationId: raceConv, messageId: raceMsg.id, expectedSenderType: 'CUSTOMER',
                actorId: customer1, content: 'Racing edit', expectedEditedAt: null,
            }, { database }),
        ])
        assert.equal(closeOutcome.status, 'fulfilled')
        const finalConv = await database.conversation.findUnique({ where: { id: raceConv } })
        assert.equal(finalConv.status, 'CLOSED')
        if (editOutcome.status === 'rejected') {
            assert.equal(editOutcome.reason.status, 409)
            assert.equal(editOutcome.reason.code, 'CONVERSATION_CLOSED')
        }
        // Any edit after close MUST fail with CONVERSATION_CLOSED
        await assert.rejects(
            () => editMessageAtomically({
                conversationId: raceConv, messageId: raceMsg.id, expectedSenderType: 'CUSTOMER',
                actorId: customer1, content: 'After close', expectedEditedAt: null,
            }, { database }),
            (e) => e.status === 409 && e.code === 'CONVERSATION_CLOSED'
        )

        // 6. >100 edits with identical timestamps & continuation drain (including outside latest 30)
        const syncConv = await createConv(customer1, 'OPEN')
        const watermarkBefore = await getDbServerTime({ database })
        const sharedEditedAt = new Date(watermarkBefore.getTime() + 1000)
        const totalEdited = 115
        for (let i = 0; i < totalEdited; i += 1) {
            await database.message.create({
                data: {
                    conversation_id: syncConv,
                    sender_type: 'CUSTOMER',
                    sender_id: customer1,
                    message_type: 'TEXT',
                    content: `Edited #${i}`,
                    edited_at: i < 105 ? sharedEditedAt : new Date(sharedEditedAt.getTime() + i),
                },
            })
        }

        // Simulate polling drain (batch 1: overlap query, batch 2: keyset continuation)
        const collected = new Map()
        const batch1 = await findEditedMessages(
            syncConv,
            { since: new Date(watermarkBefore.getTime() - 2000), sinceId: null, take: 100 },
            { database }
        )
        assert.equal(batch1.length, 101)
        const page1 = batch1.slice(0, 100)
        page1.forEach((row) => collected.set(row.id, row))

        const lastPage1 = page1[page1.length - 1]
        const batch2 = await findEditedMessages(
            syncConv,
            { since: new Date(lastPage1.edited_at), sinceId: lastPage1.id, take: 100 },
            { database }
        )
        assert.equal(batch2.length, 15)
        batch2.forEach((row) => collected.set(row.id, row))

        assert.equal(collected.size, totalEdited)
    } finally {
        if (createdConvIds.length) {
            await database.conversation.deleteMany({ where: { id: { in: createdConvIds } } })
        }
        if (createdUserIds.length) {
            await database.user.deleteMany({ where: { id: { in: createdUserIds } } })
        }
        await database.$disconnect()
        await pool.end()
    }
})
