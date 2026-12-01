// dashboard.routes.js
import express from 'express'
import * as controller from './dashboard.controller.js'
import * as convController from '../conversations/conversation.controller.js'
import { getClientIp } from '../../utils/clientIp.js'
import auth from '../../middleware/auth.middleware.js'
import { requireRole, requirePermission } from '../../middleware/roles.middleware.js'
import { validateUuidParam } from '../../middleware/validateUuid.middleware.js'
import { ADMIN_ROLES } from '../../utils/constants.js'
import { PERMISSIONS } from '../../utils/permissions.js'
import rateLimit, { ipKeyGenerator } from 'express-rate-limit'
import { adminRouter as analyticsAdminRouter } from '../analytics/analytics.routes.js'

const router = express.Router()

// Admin reply rate limiter — 60 messages per 15 minutes
const adminReplyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => ipKeyGenerator(getClientIp(req)),
    // X-Forwarded-For is intentionally ignored; the configured source is X-Real-IP or the socket.
    validate: { xForwardedForHeader: false },
    message: { message: 'Too many messages sent. Please slow down.' },
})

export const adminEditMessageLimiterKeyGenerator = (req) => req.user?.userId
    ? `user:${req.user.userId}`
    : ipKeyGenerator(getClientIp(req))

// Admin edit rate limiter — 60 edits per 15 minutes
const adminEditMessageLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: adminEditMessageLimiterKeyGenerator,
    // X-Forwarded-For is intentionally ignored; the configured source is X-Real-IP or the socket.
    validate: { xForwardedForHeader: false },
    message: { message: 'Too many message edits. Please slow down.' },
})

// All dashboard routes require an authenticated admin-type user; each area
// below additionally requires its own permission.
router.use(auth, requireRole(...ADMIN_ROLES))

/* ─── Analytics ──────────────────────────────────────────────────────────── */

router.use('/analytics', requirePermission(PERMISSIONS.ANALYTICS_VIEW), analyticsAdminRouter)

/* ─── Stats ─────────────────────────────────────────────────────────────── */

router.get('/stats', requirePermission(PERMISSIONS.DASHBOARD_VIEW), controller.getStats)

/* ─── Admin: Conversations ────────────────────────────────────────────────── */

router.use('/conversations', requirePermission(PERMISSIONS.SUPPORT_MANAGE))

// GET    /api/dashboard/conversations
router.get('/conversations', convController.adminGetConversations)

// GET    /api/dashboard/conversations/:id
router.get('/conversations/:id', validateUuidParam(), convController.adminGetConversationById)

// GET    /api/dashboard/conversations/:id/messages
router.get('/conversations/:id/messages', validateUuidParam(), convController.adminGetMessages)

// POST   /api/dashboard/conversations/:id/messages
router.post('/conversations/:id/messages', adminReplyLimiter, validateUuidParam(), convController.adminSendMessage)

// PATCH  /api/dashboard/conversations/:id/messages/:messageId
router.patch(
    '/conversations/:id/messages/:messageId',
    adminEditMessageLimiter,
    validateUuidParam('id'),
    validateUuidParam('messageId'),
    convController.adminEditMessage
)

// PATCH  /api/dashboard/conversations/:id/close
router.patch('/conversations/:id/close', validateUuidParam(), convController.adminCloseConversation)

// PATCH  /api/dashboard/conversations/:id/reopen
router.patch('/conversations/:id/reopen', validateUuidParam(), convController.adminReopenConversation)

export default router