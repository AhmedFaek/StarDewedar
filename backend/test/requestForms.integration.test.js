import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mock, test } from 'node:test'

Object.assign(process.env, {
    NODE_ENV: 'test',
    PORT: '0',
    DATABASE_URL: 'postgresql://localhost:5432/test',
    JWT_SECRET: 'test-secret',
    JWT_REFRESH_SECRET: 'test-refresh-secret',
    CLOUDINARY_NAME: 'test-cloud',
    CLOUDINARY_KEY: 'test-key',
    CLOUDINARY_SECRET: 'test-secret',
    YAHOO_EMAIL: 'test@example.invalid',
    YAHOO_PASSWORD: 'test-password',
    FRONTEND_URL: 'http://localhost:3000',
    TURNSTILE_SECRET_KEY: 'test-turnstile-secret',
    ADMIN_NOTIFICATION_EMAIL: 'ops@stardewedar.test',
})

const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n')

const store = {
    quotes: [],
    boqs: [],
    visits: [],
    emails: [],
}

// Mock repositories to capture stored records without touching any database
mock.module(new URL('../src/modules/quoteRequests/quote.repository.js', import.meta.url).href, {
    exports: {
        create: async (data, attachments = []) => {
            const record = { id: `quote-${store.quotes.length + 1}`, ...data, attachments }
            store.quotes.push(record)
            return record
        },
        findAll: async () => store.quotes,
        findById: async (id) => store.quotes.find((r) => r.id === id) || null,
        findByEmail: async () => [],
        findByStatus: async () => [],
        findByUserId: async () => [],
        update: async () => null,
    },
})

mock.module(new URL('../src/modules/boqRequests/boq.repository.js', import.meta.url).href, {
    exports: {
        create: async (data, attachments = []) => {
            const record = { id: `boq-${store.boqs.length + 1}`, ...data, attachments }
            store.boqs.push(record)
            return record
        },
        findAll: async () => store.boqs,
        findById: async (id) => store.boqs.find((r) => r.id === id) || null,
        findByEmail: async () => [],
        findByStatus: async () => [],
        findByUserId: async () => [],
        update: async () => null,
    },
})

mock.module(new URL('../src/modules/visitRequests/visit.repository.js', import.meta.url).href, {
    exports: {
        create: async (data, attachments = []) => {
            const record = { id: `visit-${store.visits.length + 1}`, ...data, attachments }
            store.visits.push(record)
            return record
        },
        findAll: async () => store.visits,
        findById: async (id) => store.visits.find((r) => r.id === id) || null,
        findByEmail: async () => [],
        findByStatus: async () => [],
        findByUserId: async () => [],
        update: async () => null,
    },
})

mock.module(new URL('../src/utils/requestAttachmentUpload.js', import.meta.url).href, {
    exports: {
        uploadRequestAttachment: async (file, { folder }) => ({
            public_id: `${folder}/${file.originalname}`,
            resource_type: 'raw',
            secure_url: `https://res.cloudinary.com/test-cloud/raw/upload/${folder}/${file.originalname}`,
            attachment_data: {
                cloudinary_public_id: `${folder}/${file.originalname}`,
                resource_type: 'raw',
                format: 'pdf',
                original_filename: file.originalname,
                mime_type: file.mimetype,
                file_size: file.size,
                status: 'ACTIVE',
            },
        }),
    },
})

mock.module(new URL('../src/utils/mailer.js', import.meta.url).href, {
    exports: {
        sendEmail: async (payload) => {
            store.emails.push(payload)
            return { id: `email-${store.emails.length}` }
        },
    },
})

const {
    sendQuoteRequestEmail,
    sendBOQRequestEmail,
    sendVisitRequestEmail,
} = await import('../src/modules/notifications/requestNotificationEmail.js')

mock.module(new URL('../src/modules/notifications/notificationRecovery.service.js', import.meta.url).href, {
    exports: {
        attemptInitialNotification: async (type, id) => {
            if (type === 'quote') {
                const record = store.quotes.find((r) => r.id === id)
                if (record) await sendQuoteRequestEmail(record)
            } else if (type === 'boq') {
                const record = store.boqs.find((r) => r.id === id)
                if (record) await sendBOQRequestEmail(record)
            } else if (type === 'visit') {
                const record = store.visits.find((r) => r.id === id)
                if (record) await sendVisitRequestEmail(record)
            }
            return { ok: true }
        },
    },
})

const express = (await import('express')).default
const { default: quoteRoutes } = await import('../src/modules/quoteRequests/quote.routes.js')
const { default: boqRoutes } = await import('../src/modules/boqRequests/boq.routes.js')
const { default: visitRoutes } = await import('../src/modules/visitRequests/visit.routes.js')
const { getCairoDateString } = await import('../src/modules/visitRequests/visit.validation.js')

const app = express()
app.use(express.json())
app.use('/api/quote-requests', quoteRoutes)
app.use('/api/boq-requests', boqRoutes)
app.use('/api/visit-requests', visitRoutes)
app.use((err, _req, res, _next) => {
    const status = err?.status || (err?.name === 'ZodError' ? 400 : 500)
    res.status(status).json({ error: err?.message || 'Error', code: err?.code })
})

const listen = async (t) => {
    const server = createServer(app)
    await new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(0, '127.0.0.1', resolve)
    })
    t.after(() => new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()))
    }))
    return `http://127.0.0.1:${server.address().port}`
}

const mockTurnstileFetch = (t) => {
    const originalFetch = global.fetch
    t.after(() => {
        global.fetch = originalFetch
    })
    global.fetch = async (url, init) => {
        if (String(url).includes('challenges.cloudflare.com/turnstile')) {
            const bodyStr = init?.body ? String(init.body) : ''
            const ok = bodyStr.includes('valid-turnstile-token')
            return {
                ok: true,
                status: 200,
                json: async () => (ok
                    ? { success: true, hostname: 'localhost', action: 'public_request', challenge_ts: new Date().toISOString() }
                    : { success: false, 'error-codes': ['invalid-input-response'] }),
            }
        }
        return originalFetch(url, init)
    }
}

test('Integration: Quote request fails on invalid Turnstile, then succeeds on retry with stored record and email', async (t) => {
    store.quotes.length = 0
    store.emails.length = 0
    mockTurnstileFetch(t)
    const baseUrl = await listen(t)

    const buildForm = () => {
        const fd = new FormData()
        fd.append('first_name', 'Ahmed')
        fd.append('last_name', 'Khaled')
        fd.append('phone', '01012345678')
        fd.append('email', 'ahmed.test@example.invalid')
        fd.append('custom_product_name', 'Custom 630A Panel')
        fd.append('details', '[Custom Product: Custom 630A Panel]\nNeed IP55 switchgear for Cairo plant.')
        fd.append('sdc_ref', '')
        return fd
    }

    // 1. Failed Turnstile attempt -> 403, zero records, zero emails
    const failedRes = await fetch(`${baseUrl}/api/quote-requests`, {
        method: 'POST',
        headers: {
            'X-Turnstile-Token': 'expired-bad-token',
            'X-Form-Elapsed-Ms': '5000',
        },
        body: buildForm(),
    })
    assert.equal(failedRes.status, 403)
    assert.equal(store.quotes.length, 0)
    assert.equal(store.emails.length, 0)

    // 2. Retry with valid Turnstile token -> 201, record persisted + email sent
    const retryRes = await fetch(`${baseUrl}/api/quote-requests`, {
        method: 'POST',
        headers: {
            'X-Turnstile-Token': 'valid-turnstile-token',
            'X-Form-Elapsed-Ms': '8500',
        },
        body: buildForm(),
    })
    assert.equal(retryRes.status, 201)
    assert.equal(store.quotes.length, 1)
    assert.equal(store.quotes[0].first_name, 'Ahmed')
    assert.equal(store.quotes[0].last_name, 'Khaled')
    assert.match(store.quotes[0].details, /\[Custom Product: Custom 630A Panel\]/)
    assert.equal(store.emails.length, 1)
    assert.match(store.emails[0].html, /Ahmed Khaled/)
    assert.match(store.emails[0].html, /Custom 630A Panel/)
})

test('Integration: BOQ request stores primary BOQ + supporting PDF and dispatches notification email', async (t) => {
    store.boqs.length = 0
    store.emails.length = 0
    mockTurnstileFetch(t)
    const baseUrl = await listen(t)

    const fd = new FormData()
    fd.append('name', 'Tarek Mansour')
    fd.append('company_name', 'Delta Industrial')
    fd.append('email', 'tarek.test@example.invalid')
    fd.append('phone', '+201012345678')
    fd.append('project_name', '6th of October Substation')
    fd.append('project_location', 'Giza, Egypt')
    fd.append('project_type', 'industrial')
    fd.append('additional_requirements', 'Include hot-dip galvanized cable trays.')
    fd.append('boq_file', new Blob([VALID_PDF], { type: 'application/pdf' }), 'main-boq.pdf')
    fd.append('supporting_docs', new Blob([VALID_PDF], { type: 'application/pdf' }), 'layout.pdf')
    fd.append('sdc_ref', '')

    const res = await fetch(`${baseUrl}/api/boq-requests`, {
        method: 'POST',
        headers: {
            'X-Turnstile-Token': 'valid-turnstile-token',
            'X-Form-Elapsed-Ms': '6200',
        },
        body: fd,
    })

    assert.equal(res.status, 201)
    assert.equal(store.boqs.length, 1)
    assert.equal(store.boqs[0].project_name, '6th of October Substation')
    assert.equal(store.boqs[0].attachments.length, 2)
    assert.equal(store.emails.length, 1)
    assert.match(store.emails[0].html, /6th of October Substation/)
})

test('Integration: Visit request persists plain Cairo date + preferred_time_slot and supports legacy requests without time slot', async (t) => {
    store.visits.length = 0
    store.emails.length = 0
    mockTurnstileFetch(t)
    const baseUrl = await listen(t)
    const todayCairo = getCairoDateString()

    // 1. With preferred_time_slot
    const fd1 = new FormData()
    fd1.append('factory_name', 'Nile Packaging Plant')
    fd1.append('factory_activity', 'Packaging')
    fd1.append('name', 'Sara Hassan')
    fd1.append('phone_number', '01012345678')
    fd1.append('whatsapp_number', '01012345678')
    fd1.append('email', 'sara.test@example.invalid')
    fd1.append('address', '10th of Ramadan Industrial Zone, Plot 14')
    fd1.append('preferred_date', todayCairo)
    fd1.append('preferred_time_slot', 'afternoon')
    fd1.append('details', 'Inspect main MDB and capacitor bank.')
    fd1.append('sdc_ref', '')

    const res1 = await fetch(`${baseUrl}/api/visit-requests`, {
        method: 'POST',
        headers: {
            'X-Turnstile-Token': 'valid-turnstile-token',
            'X-Form-Elapsed-Ms': '7000',
        },
        body: fd1,
    })
    assert.equal(res1.status, 201)
    assert.equal(store.visits.length, 1)
    assert.equal(store.visits[0].preferred_date.toISOString(), `${todayCairo}T12:00:00.000Z`)
    assert.equal(store.visits[0].preferred_time_slot, 'afternoon')
    assert.equal(store.emails.length, 1)
    assert.match(store.emails[0].html, /Afternoon \(12:00 – 17:00\)/)

    // 2. Legacy request without preferred_time_slot
    const fd2 = new FormData()
    fd2.append('factory_name', 'Legacy Works')
    fd2.append('factory_activity', 'Logistics')
    fd2.append('name', 'Omar Ali')
    fd2.append('phone_number', '01112345678')
    fd2.append('email', 'omar.test@example.invalid')
    fd2.append('address', 'Sadat City Industrial Area')
    fd2.append('preferred_date', todayCairo)
    fd2.append('details', 'General facility assessment.')
    fd2.append('sdc_ref', '')

    const res2 = await fetch(`${baseUrl}/api/visit-requests`, {
        method: 'POST',
        headers: {
            'X-Turnstile-Token': 'valid-turnstile-token',
            'X-Form-Elapsed-Ms': '7000',
        },
        body: fd2,
    })
    assert.equal(res2.status, 201)
    assert.equal(store.visits.length, 2)
    assert.equal(store.visits[1].preferred_time_slot, null)
})
