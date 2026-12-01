export const DRAFT_KEY_PREFIX = 'sdc:request-draft:v1:'
export const DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000 // 14 days (logged-in users)
export const GUEST_DRAFT_TTL_MS = 3 * 24 * 60 * 60 * 1000 // 3 days (guests)

const EXCLUDED_FIELDS = new Set([
  'file',
  'file_url',
  'boq_file',
  'supporting_docs',
  'turnstileToken',
  'sdc_ref',
])

const GUEST_EXCLUDED_PII_FIELDS = new Set([
  'email',
  'phone',
  'phone_number',
  'whatsapp_number',
])

export function isGuestUserId(userId) {
  return !userId || String(userId) === 'guest'
}

export function getDraftTtlMs(userId = 'guest') {
  return isGuestUserId(userId) ? GUEST_DRAFT_TTL_MS : DRAFT_TTL_MS
}

export function buildDraftKey(formType, userId = 'guest') {
  const safeUser = userId ? String(userId) : 'guest'
  return `${DRAFT_KEY_PREFIX}${safeUser}:${formType}`
}

export function sanitizeDraftData(data = {}, { isGuest = false } = {}) {
  const clean = {}
  for (const [key, value] of Object.entries(data || {})) {
    if (EXCLUDED_FIELDS.has(key)) continue
    if (isGuest && GUEST_EXCLUDED_PII_FIELDS.has(key)) continue
    if (typeof File !== 'undefined' && value instanceof File) continue
    if (Array.isArray(value) && value.some((v) => typeof File !== 'undefined' && v instanceof File)) continue
    clean[key] = value
  }
  return clean
}

export function hasDraftContent(data = {}, { isGuest = false } = {}) {
  return Object.values(sanitizeDraftData(data, { isGuest })).some((val) => {
    if (typeof val === 'string') return val.trim().length > 0
    if (typeof val === 'boolean') return false
    return Boolean(val)
  })
}

function getSafeStorage(storage) {
  if (storage) return storage
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage
  }
  return null
}

export function saveRequestDraft(formType, data, { userId = 'guest', now = Date.now(), storage } = {}) {
  const store = getSafeStorage(storage)
  if (!store) {
    return { ok: false, error: 'STORAGE_UNAVAILABLE' }
  }

  const isGuest = isGuestUserId(userId)
  const key = buildDraftKey(formType, userId)
  const payload = {
    version: 1,
    savedAt: now,
    data: sanitizeDraftData(data, { isGuest }),
  }

  try {
    store.setItem(key, JSON.stringify(payload))
    return { ok: true, savedAt: now, error: null }
  } catch (err) {
    const code = err?.name === 'QuotaExceededError' ? 'QUOTA_EXCEEDED' : 'STORAGE_ERROR'
    return { ok: false, error: code }
  }
}

export function loadRequestDraft(formType, { userId = 'guest', now = Date.now(), storage } = {}) {
  const store = getSafeStorage(storage)
  if (!store) return null

  const isGuest = isGuestUserId(userId)
  const ttlMs = getDraftTtlMs(userId)
  const key = buildDraftKey(formType, userId)
  try {
    const raw = store.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || !parsed.savedAt || !parsed.data) {
      store.removeItem(key)
      return null
    }
    if (now - Number(parsed.savedAt) > ttlMs) {
      store.removeItem(key)
      return null
    }
    return {
      savedAt: Number(parsed.savedAt),
      data: sanitizeDraftData(parsed.data, { isGuest }),
    }
  } catch {
    try {
      store.removeItem(key)
    } catch {
      // ignore storage errors
    }
    return null
  }
}

export function clearRequestDraft(formType, { userId = 'guest', storage } = {}) {
  const store = getSafeStorage(storage)
  if (!store) return
  try {
    store.removeItem(buildDraftKey(formType, userId))
  } catch {
    // ignore storage errors
  }
}

export function clearAllRequestDrafts({ storage } = {}) {
  const store = getSafeStorage(storage)
  if (!store) return
  try {
    const keysToRemove = []
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i)
      if (key && key.startsWith(DRAFT_KEY_PREFIX)) {
        keysToRemove.push(key)
      }
    }
    keysToRemove.forEach((key) => store.removeItem(key))
  } catch {
    // ignore storage errors
  }
}
