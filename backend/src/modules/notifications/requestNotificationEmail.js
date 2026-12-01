import {
    buildNotificationEmail,
    createSdcMonogramAttachment,
    formatDateOnly,
    SDC_MONOGRAM_CID,
} from '../../utils/email.template.js'
import { sendEmail } from '../../utils/mailer.js'
import env from '../../config/env.js'
import { sanitizeEmailText } from '../../utils/htmlEscaper.js'

const TIME_SLOT_LABELS = {
    morning: 'Morning (09:00 – 12:00)',
    afternoon: 'Afternoon (12:00 – 17:00)',
}

export const sendVisitRequestEmail = async (visitRequest, attachmentLinks = []) => {
    const name = visitRequest.name || 'Valued Customer'
    const email = visitRequest.email
    const phone = visitRequest.phone_number
    const whatsapp = visitRequest.whatsapp_number
    const factoryName = visitRequest.factory_name
    const factoryActivity = visitRequest.factory_activity
    const address = visitRequest.address
    const details = visitRequest.details
    const status = visitRequest.status || 'pending'
    const preferredDateFormatted = formatDateOnly(visitRequest.preferred_date)
    const preferredTimeSlotLabel = visitRequest.preferred_time_slot
        ? (TIME_SLOT_LABELS[visitRequest.preferred_time_slot] || visitRequest.preferred_time_slot)
        : null
    const requestInfo = [
        factoryName ? { label: 'Factory Name', value: factoryName } : null,
        factoryActivity ? { label: 'Activity', value: factoryActivity } : null,
        address ? { label: 'Address', value: address } : null,
        whatsapp ? { label: 'WhatsApp', value: whatsapp } : null,
        preferredDateFormatted ? { label: 'Preferred Date', value: preferredDateFormatted } : null,
        preferredTimeSlotLabel ? { label: 'Preferred Time Slot', value: preferredTimeSlotLabel } : null,
    ].filter(Boolean)
    const adminUrl = env.adminUrl ? `${env.adminUrl}/requests?tab=visit` : null
    const html = buildNotificationEmail({
        requestType: 'VISIT',
        customerInfo: { name, email, phone, status },
        requestInfo,
        details,
        attachments: attachmentLinks,
        customerEmail: email,
        logoCid: SDC_MONOGRAM_CID,
        adminUrl,
    })

    return sendEmail({
        subject: `New Visit Request — ${sanitizeEmailText(name, 60)} — SDC`,
        html,
        attachments: [createSdcMonogramAttachment()],
    })
}

export const sendQuoteRequestEmail = async (quoteRequest, attachmentLinks = []) => {
    const firstName = quoteRequest.first_name || ''
    const lastName = quoteRequest.last_name || ''
    const fullName = `${firstName} ${lastName}`.trim() || 'Valued Customer'
    const email = quoteRequest.email
    const phone = quoteRequest.phone
    const status = quoteRequest.status || 'pending'
    const productName = quoteRequest.product?.name_ar
        || quoteRequest.product?.name_en
        || quoteRequest.product_name_ar_snapshot
        || quoteRequest.product_name_en_snapshot
        || quoteRequest.custom_product_name
    const requestInfo = productName ? [{ label: 'Product', value: productName }] : []
    const adminUrl = env.adminUrl ? `${env.adminUrl}/requests?tab=quote` : null
    const html = buildNotificationEmail({
        requestType: 'QUOTE',
        customerInfo: { name: fullName, email, phone, status },
        requestInfo,
        details: quoteRequest.details,
        attachments: attachmentLinks,
        customerEmail: email,
        logoCid: SDC_MONOGRAM_CID,
        adminUrl,
    })

    return sendEmail({
        subject: `New Quote Request — ${sanitizeEmailText(fullName, 60)} — SDC`,
        html,
        attachments: [createSdcMonogramAttachment()],
    })
}

export const sendBOQRequestEmail = async (boqRequest, attachmentLinks = []) => {
    const name = boqRequest.name || 'Valued Customer'
    const company = boqRequest.company_name
    const email = boqRequest.email
    const phone = boqRequest.phone
    const requestInfo = [
        boqRequest.project_name ? { label: 'Project Name', value: boqRequest.project_name } : null,
        boqRequest.project_location ? { label: 'Location', value: boqRequest.project_location } : null,
        boqRequest.project_type ? { label: 'Project Type', value: boqRequest.project_type } : null,
    ].filter(Boolean)
    const adminUrl = env.adminUrl ? `${env.adminUrl}/requests?tab=boq` : null
    const html = buildNotificationEmail({
        requestType: 'BOQ',
        customerInfo: {
            name,
            company,
            email,
            phone,
            status: boqRequest.status || 'pending',
        },
        requestInfo,
        details: boqRequest.additional_requirements,
        detailsTitle: 'Additional Requirements',
        attachments: attachmentLinks,
        customerEmail: email,
        logoCid: SDC_MONOGRAM_CID,
        adminUrl,
    })
    const subjectCompanyPart = company
        ? `${sanitizeEmailText(company, 60)} (${sanitizeEmailText(name, 60)})`
        : sanitizeEmailText(name, 60)

    return sendEmail({
        subject: `New BOQ Request — ${subjectCompanyPart} — SDC`,
        html,
        attachments: [createSdcMonogramAttachment()],
    })
}
