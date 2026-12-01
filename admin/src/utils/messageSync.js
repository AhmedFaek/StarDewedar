export const MESSAGE_EDIT_WINDOW_MS = 15 * 60 * 1000
export const MAX_MESSAGE_LENGTH = 2000

/**
 * Compute offset between server clock and local browser clock.
 * Positive values mean the server clock is ahead of local Date.now().
 */
export const computeClockOffsetMs = (serverTime, localNowMs = Date.now()) => {
  if (!serverTime) return 0
  const serverMs = new Date(serverTime).getTime()
  if (!Number.isFinite(serverMs)) return 0
  return serverMs - localNowMs
}

/**
 * Check whether a message is strictly within the 15-minute editing window
 * using the server-adjusted clock estimate.
 * Exact 15 minutes or older returns false (matching backend `clock_timestamp() < created_at + INTERVAL '15 minutes'`).
 */
export const isWithinEditWindow = (
  createdAt,
  { clockOffsetMs = 0, localNowMs = Date.now() } = {}
) => {
  if (!createdAt) return false
  const createdMs = new Date(createdAt).getTime()
  if (!Number.isFinite(createdMs)) return false
  const estimatedServerNow = localNowMs + clockOffsetMs
  return estimatedServerNow - createdMs < MESSAGE_EDIT_WINDOW_MS
}

/**
 * UI eligibility helper for admin inline message editing.
 * Enforces strict per-admin ownership (`sender_id === currentUserId`) equally for all admin roles including super_admin.
 * Backend remains authoritative for all security and deadline enforcement.
 */
export const canAdminEditMessage = (
  message,
  { currentUserId, conversationStatus, clockOffsetMs = 0, localNowMs = Date.now() } = {}
) => {
  if (!message || !currentUserId) return false
  if (conversationStatus !== 'OPEN') return false
  if (message.sender_type !== 'ADMIN') return false
  if (message.sender_id !== currentUserId) return false
  if (message.message_type !== 'TEXT') return false
  return isWithinEditWindow(message.created_at, { clockOffsetMs, localNowMs })
}

/**
 * Map backend message-edit API errors to localized admin translation strings.
 */
export const getAdminEditErrorMessage = (error, t) => {
  const code = String(error?.code || '').toUpperCase()
  const status = error?.status

  if (code === 'MESSAGE_EDIT_WINDOW_EXPIRED') {
    return t('conversations.editErrors.windowExpired')
  }
  if (code === 'CONVERSATION_CLOSED') {
    return t('conversations.editErrors.conversationClosed')
  }
  if (code === 'MESSAGE_EDIT_CONFLICT') {
    return t('conversations.editErrors.conflict')
  }
  if (code === 'MESSAGE_EDIT_FORBIDDEN' || status === 403) {
    return t('conversations.editErrors.forbidden')
  }
  if (code === 'MESSAGE_NOT_EDITABLE') {
    return t('conversations.editErrors.notEditable')
  }
  if (status === 429) {
    return t('conversations.editErrors.rateLimited')
  }
  if (code === 'VALIDATION_ERROR') {
    return error?.message || t('conversations.editErrors.generic')
  }
  return error?.message || t('conversations.editErrors.generic')
}

/**
 * Decide whether an incoming edited message snapshot should replace the currently stored version.
 * Safely deduplicates overlapping 2-second poll windows and prevents regressing to older versions.
 */
export const shouldApplyMessageEdit = (existingMessage, incomingEdit) => {
  if (!existingMessage || !incomingEdit || !incomingEdit.edited_at) return false

  const incomingMs = new Date(incomingEdit.edited_at).getTime()
  if (!Number.isFinite(incomingMs)) return false

  if (!existingMessage.edited_at) {
    return true
  }

  const existingMs = new Date(existingMessage.edited_at).getTime()
  if (!Number.isFinite(existingMs)) return true

  if (incomingMs > existingMs) return true
  if (incomingMs === existingMs && incomingEdit.content !== existingMessage.content) return true
  return false
}

/**
 * Reconcile a polled message page + drained editedMessages batch into existing chronological messages.
 * - Updates existing messages in-place (including messages older than the latest 30) without scrolling.
 * - Deduplicates overlapping edits by preferring the newest edited_at.
 * - Appends only genuinely new messages and signals `hasNewMessage` only when new messages arrive.
 * - Preserves older paginated messages and minimizes object churn for unchanged items.
 */
export const reconcilePolledMessages = (
  prevMessages = [],
  { polledNewestFirst = [], editedMessages = [], lastMessageId = null } = {}
) => {
  const editMap = new Map()
  for (const item of editedMessages || []) {
    if (!item?.id || !item.edited_at) continue
    const existing = editMap.get(item.id)
    if (!existing || shouldApplyMessageEdit(existing, item)) {
      editMap.set(item.id, item)
    }
  }

  const polledMap = new Map()
  for (const item of polledNewestFirst || []) {
    if (item?.id) polledMap.set(item.id, item)
  }

  let changed = false
  const existingIds = new Set()

  const updatedExisting = prevMessages.map((msg) => {
    existingIds.add(msg.id)
    let next = msg

    const editCandidate = editMap.get(msg.id)
    if (editCandidate && shouldApplyMessageEdit(next, editCandidate)) {
      next = {
        ...next,
        content: editCandidate.content,
        edited_at: editCandidate.edited_at,
      }
      changed = true
    }

    const polledCandidate = polledMap.get(msg.id)
    if (polledCandidate && shouldApplyMessageEdit(next, polledCandidate)) {
      next = {
        ...next,
        content: polledCandidate.content,
        edited_at: polledCandidate.edited_at,
      }
      changed = true
    }

    return next
  })

  const newlyArrived = [...(polledNewestFirst || [])]
    .reverse()
    .filter((msg) => msg?.id && !existingIds.has(msg.id))

  const hasNewMessage = newlyArrived.length > 0
  if (hasNewMessage) changed = true

  const messages = changed ? [...updatedExisting, ...newlyArrived] : prevMessages
  const newestPolledId = polledNewestFirst?.[0]?.id ?? null
  const latestMessageId = newestPolledId || lastMessageId

  return {
    messages,
    latestMessageId,
    hasNewMessage,
    changed,
  }
}

/**
 * Poll the latest message page and drain all edit-sync batches until `hasMoreEdits === false`.
 * Preserves the original `serverTime` watermark from the first response throughout the entire drain cycle.
 * Throws on any failed request so the caller keeps its previous watermark untouched.
 */
export const pollConversationWithEditDrain = async ({
  fetchPage,
  conversationId,
  limit = 30,
  editedSince = null,
  maxBatches = 20,
}) => {
  const firstParams = { limit }
  if (editedSince) firstParams.editedSince = editedSince

  const firstRes = await fetchPage(conversationId, firstParams)
  const firstData = firstRes?.data || {}

  const batchServerTime = firstData.serverTime || null
  const allEdited = [...(firstData.editedMessages || [])]

  let current = firstData
  let batchCount = 1

  while (
    current.hasMoreEdits &&
    current.nextEditCursor?.editedAt &&
    current.nextEditCursor?.id &&
    batchCount < maxBatches
  ) {
    const nextRes = await fetchPage(conversationId, {
      limit,
      editedSince: current.nextEditCursor.editedAt,
      editedSinceId: current.nextEditCursor.id,
    })
    current = nextRes?.data || {}
    if (Array.isArray(current.editedMessages) && current.editedMessages.length > 0) {
      allEdited.push(...current.editedMessages)
    }
    batchCount += 1
  }

  return {
    firstData,
    editedMessages: allEdited,
    nextWatermark: batchServerTime,
    serverTime: batchServerTime,
    drainedAll: !current.hasMoreEdits,
  }
}
