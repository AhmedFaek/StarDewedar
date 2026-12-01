import { z } from 'zod'
import { egyptianPhoneSchema, optionalEgyptianPhoneSchema } from '../../utils/egyptianPhone.validation.js'
import { requestStatusSchema } from '../../utils/requestStatus.js'

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/
const CAIRO_TIME_ZONE = 'Africa/Cairo'

export const getCairoDateString = (now = new Date()) =>
    new Intl.DateTimeFormat('en-CA', {
        timeZone: CAIRO_TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(now)

export const extractCalendarDate = (val) => {
    if (typeof val !== 'string') return null
    const trimmed = val.trim()
    if (DATE_ONLY_REGEX.test(trimmed)) {
        const [y, m, d] = trimmed.split('-').map(Number)
        const parsed = new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
        const isRealDate =
            parsed.getUTCFullYear() === y &&
            parsed.getUTCMonth() === m - 1 &&
            parsed.getUTCDate() === d
        return isRealDate ? trimmed : null
    }
    if (trimmed.includes('T') && !Number.isNaN(Date.parse(trimmed))) {
        return getCairoDateString(new Date(trimmed))
    }
    return null
}

export const isPreferredDateOnOrAfterCairoToday = (val, now = new Date()) => {
    const calendarDate = extractCalendarDate(val)
    if (!calendarDate) return false
    return calendarDate >= getCairoDateString(now)
}

const createPreferredDateSchema = z
    .string()
    .trim()
    .refine((val) => extractCalendarDate(val) !== null, {
        message: 'Preferred date must be a valid YYYY-MM-DD calendar date.',
    })
    .refine((val) => isPreferredDateOnOrAfterCairoToday(val), {
        message: 'Preferred date cannot be in the past.',
    })

const updatePreferredDateSchema = z
    .string()
    .trim()
    .refine((val) => extractCalendarDate(val) !== null, {
        message: 'Preferred date must be a valid YYYY-MM-DD calendar date.',
    })

const preferredTimeSlotSchema = z.enum(['morning', 'afternoon']).optional().nullable()

export const createVisitRequestSchema = z.object({
    factory_name: z.string().min(2).max(200),
    factory_activity: z.string().min(2).max(200),
    name: z.string().min(2).max(100),
    phone_number: egyptianPhoneSchema,
    whatsapp_number: optionalEgyptianPhoneSchema,
    email: z.string().trim().email().max(254),
    address: z.string().min(5).max(500),
    preferred_date: createPreferredDateSchema,
    preferred_time_slot: preferredTimeSlotSchema,
    details: z.string().min(5).max(10000),
    file_url: z.never().optional(),
})

export const updateVisitRequestSchema = z.object({
    status: requestStatusSchema.optional(),
    factory_name: z.string().min(2).max(200).optional(),
    factory_activity: z.string().min(2).max(200).optional(),
    name: z.string().min(2).max(100).optional(),
    phone_number: egyptianPhoneSchema.optional(),
    whatsapp_number: optionalEgyptianPhoneSchema,
    email: z.string().email().max(254).optional(),
    address: z.string().min(5).max(500).optional(),
    preferred_date: updatePreferredDateSchema.optional(),
    preferred_time_slot: preferredTimeSlotSchema,
    details: z.string().min(5).max(10000).optional(),
})
