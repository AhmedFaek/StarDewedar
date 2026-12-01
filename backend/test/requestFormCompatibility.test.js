import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

import { createQuoteRequestSchema } from '../src/modules/quoteRequests/quote.validation.js'
import { createBOQRequestSchema } from '../src/modules/boqRequests/boq.validation.js'
import { createVisitRequestSchema } from '../src/modules/visitRequests/visit.validation.js'
import { validateUploadedFile } from '../src/utils/uploadValidation.js'
import { formatDateOnly } from '../src/utils/email.template.js'

const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n')

test('Quote validation: accepts valid English & Arabic names, rejects single-word/short names and invalid phones', () => {
    const validArabic = createQuoteRequestSchema.safeParse({
        first_name: 'أحمد',
        last_name: 'خالد',
        phone: '+201012345678',
        email: 'ahmed@example.com',
        product_id: 'prod-1',
        details: 'Need 400A distribution board for Cairo site.',
    })
    assert.equal(validArabic.success, true)

    // Single-word name (missing last_name)
    const singleWord = createQuoteRequestSchema.safeParse({
        first_name: 'Ahmed',
        last_name: '',
        phone: '01012345678',
        email: 'ahmed@example.com',
        product_id: 'prod-1',
        details: 'Need 400A distribution board.',
    })
    assert.equal(singleWord.success, false)

    // 0020... prefix rejected by backend egyptianPhoneSchema
    const doubleZeroPhone = createQuoteRequestSchema.safeParse({
        first_name: 'Ahmed',
        last_name: 'Khaled',
        phone: '00201012345678',
        email: 'ahmed@example.com',
        product_id: 'prod-1',
        details: 'Need 400A distribution board.',
    })
    assert.equal(doubleZeroPhone.success, false)

    // Over 10,000 chars rejected
    const overMaxDetails = createQuoteRequestSchema.safeParse({
        first_name: 'Ahmed',
        last_name: 'Khaled',
        phone: '01012345678',
        email: 'ahmed@example.com',
        product_id: 'prod-1',
        details: 'a'.repeat(10001),
    })
    assert.equal(overMaxDetails.success, false)
})

test('BOQ validation: accepts valid payload up to 10,000 chars and rejects >10,000 chars or invalid project_type', () => {
    const validBoq = createBOQRequestSchema.safeParse({
        name: 'Mostafa Mad',
        company_name: 'Delta Contracting',
        email: 'mostafa@example.com',
        phone: '01012345678',
        project_name: 'Substation Expansion',
        project_location: '10th of Ramadan City',
        project_type: 'other',
        additional_requirements: '[Project type: Water plant]\n' + 'x'.repeat(9900),
    })
    assert.equal(validBoq.success, true)

    const tooLong = createBOQRequestSchema.safeParse({
        name: 'Mostafa Mad',
        company_name: 'Delta Contracting',
        email: 'mostafa@example.com',
        phone: '01012345678',
        project_name: 'Substation Expansion',
        project_location: '10th of Ramadan City',
        project_type: 'industrial',
        additional_requirements: 'x'.repeat(10001),
    })
    assert.equal(tooLong.success, false)
})

test('Visit validation: accepts plain YYYY-MM-DD date + preferred_time_slot, handles whatsapp_number checked/unchecked', () => {
    const validSamePhone = createVisitRequestSchema.safeParse({
        factory_name: 'Northern Works',
        factory_activity: 'Manufacturing',
        name: 'Ahmed Khaled',
        phone_number: '01012345678',
        whatsapp_number: '01012345678',
        email: 'ahmed@example.com',
        address: '10th of Ramadan Industrial Zone',
        preferred_date: '2026-12-15',
        preferred_time_slot: 'morning',
        details: 'Inspect main switchgear room.',
    })
    assert.equal(validSamePhone.success, true)

    const validNoWhatsapp = createVisitRequestSchema.safeParse({
        factory_name: 'Northern Works',
        factory_activity: 'Manufacturing',
        name: 'Ahmed Khaled',
        phone_number: '+201012345678',
        whatsapp_number: '',
        email: 'ahmed@example.com',
        address: '10th of Ramadan Industrial Zone',
        preferred_date: '2026-12-15',
        preferred_time_slot: 'afternoon',
        details: 'Inspect main switchgear room.',
    })
    assert.equal(validNoWhatsapp.success, true)

    const invalidTimeSlot = createVisitRequestSchema.safeParse({
        factory_name: 'Northern Works',
        factory_activity: 'Manufacturing',
        name: 'Ahmed Khaled',
        phone_number: '01012345678',
        email: 'ahmed@example.com',
        address: '10th of Ramadan Industrial Zone',
        preferred_date: '2026-12-15',
        preferred_time_slot: 'midnight',
        details: 'Inspect main switchgear room.',
    })
    assert.equal(invalidTimeSlot.success, false)
})

test('Upload byte validation: accepts valid PDF, rejects wrong type (.dwg) and empty 0-byte file with 400 INVALID_UPLOAD', async () => {
    await assert.doesNotReject(() =>
        validateUploadedFile({
            originalname: 'spec.pdf',
            mimetype: 'application/pdf',
            size: VALID_PDF.length,
            buffer: VALID_PDF,
        })
    )

    await assert.rejects(
        () =>
            validateUploadedFile({
                originalname: 'blueprint.dwg',
                mimetype: 'application/acad',
                size: 100,
                buffer: Buffer.from('AC1027'),
            }),
        (err) => err.code === 'INVALID_UPLOAD' && err.status === 400
    )

    await assert.rejects(
        () =>
            validateUploadedFile({
                originalname: 'empty.pdf',
                mimetype: 'application/pdf',
                size: 0,
                buffer: Buffer.alloc(0),
            }),
        (err) => err.code === 'INVALID_UPLOAD' && err.status === 400
    )
})

test('Visit service & notification email: persists preferred_time_slot & noon-UTC date, email shows date-only (Africa/Cairo) + time slot', async () => {
    const persistedRecords = []
    const sentEmails = []

    mock.module('../src/modules/visitRequests/visit.repository.js', {
        namedExports: {
            create: async (visitData) => {
                const record = { id: 'visit-uuid-1234', ...visitData }
                persistedRecords.push(record)
                return record
            },
            findAll: async () => [],
            findById: async () => null,
            findByEmail: async () => [],
            findByStatus: async () => [],
            update: async () => null,
        },
    })
    mock.module('../src/modules/notifications/notificationRecovery.service.js', {
        namedExports: {
            attemptInitialNotification: async () => ({}),
        },
    })
    mock.module('../src/utils/mailer.js', {
        namedExports: {
            sendEmail: async (payload) => {
                sentEmails.push(payload)
                return { id: 'email-1' }
            },
        },
    })

    const { createVisitRequest } = await import('../src/modules/visitRequests/visit.service.js')
    const { sendVisitRequestEmail } = await import('../src/modules/notifications/requestNotificationEmail.js')

    const created = await createVisitRequest({
        factory_name: 'Delta Steel',
        factory_activity: 'Metallurgy',
        name: 'Ahmed Khaled',
        phone_number: '01012345678',
        whatsapp_number: '01012345678',
        email: 'ahmed@example.com',
        address: '10th of Ramadan City',
        preferred_date: '2026-12-15',
        preferred_time_slot: 'morning',
        details: 'Transformer inspection',
    })

    assert.equal(persistedRecords.length, 1)
    assert.equal(persistedRecords[0].preferred_time_slot, 'morning')
    assert.equal(persistedRecords[0].preferred_date.toISOString(), '2026-12-15T12:00:00.000Z')
    assert.equal(formatDateOnly(persistedRecords[0].preferred_date, 'Africa/Cairo'), '15 December 2026')

    await sendVisitRequestEmail(created)
    assert.equal(sentEmails.length, 1)
    assert.match(sentEmails[0].html, /15 December 2026/)
    assert.doesNotMatch(sentEmails[0].html, /15 December 2026 at/)
    assert.match(sentEmails[0].html, /Preferred Time Slot/)
    assert.match(sentEmails[0].html, /Morning \(09:00 – 12:00\)/)
})

