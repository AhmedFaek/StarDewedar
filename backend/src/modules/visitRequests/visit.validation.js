import { z } from 'zod'
import { egyptianPhoneSchema, optionalEgyptianPhoneSchema } from '../../utils/egyptianPhone.validation.js'
import { requestStatusSchema } from '../../utils/requestStatus.js'

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/
const preferredDateSchema = z.string().trim().refine((val) => {
    if (DATE_ONLY_REGEX.test(val)) {
        const [y, m, d] = val.split('-').map(Number)
        const parsed = new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
        return parsed.getUTCFullYear() === y && parsed.getUTCMonth() === m - 1 && parsed.getUTCDate() === d
    }
    return !Number.isNaN(Date.parse(val)) && val.includes('T')
}, 'Preferred date must be a valid YYYY-MM-DD date or ISO datetime.')

const preferredTimeSlotSchema = z.enum(['morning', 'afternoon']).optional().nullable()

export const createVisitRequestSchema = z.object({
    factory_name: z.string().min(2).max(200),
    factory_activity: z.string().min(2).max(200),
    name: z.string().min(2).max(100),
    phone_number: egyptianPhoneSchema,
    whatsapp_number: optionalEgyptianPhoneSchema,
    email: z.string().trim().email().max(254),
    address: z.string().min(5).max(500),
    preferred_date: preferredDateSchema,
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
    preferred_date: preferredDateSchema.optional(),
    preferred_time_slot: preferredTimeSlotSchema,
    details: z.string().min(5).max(10000).optional(),
})
