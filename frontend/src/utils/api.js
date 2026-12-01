import { getValidAccessToken, refreshAccessToken, saveTokens, saveUser, clearAuth } from './auth.js'
import { createApiError } from './apiErrorHandler.js'
import { NetworkRequestError } from './formSubmission.js'

const API_URL = import.meta.env?.VITE_API_URL || 'http://localhost:5000/api'
const API_ORIGIN = new URL(API_URL, window.location.origin).origin

const requestFetch = async (...args) => {
  try {
    return await fetch(...args)
  } catch (error) {
    throw new NetworkRequestError(error)
  }
}

// ── In-memory cache for static catalog endpoints ──────────────────────────────
const CACHE_TTL = 60_000 // 60 seconds
const cache = new Map() // key → { data, timestamp, promise }

function cachedFetch(key, fetchFn) {
  const now = Date.now()
  const entry = cache.get(key)

  // Return cached data if still valid
  if (entry && entry.data !== undefined && now - entry.timestamp < CACHE_TTL) {
    return Promise.resolve(entry.data)
  }

  // Deduplicate: if a request for this key is already in-flight, reuse it
  if (entry && entry.promise) {
    return entry.promise
  }

  // Start new fetch and store the promise for deduplication
  const promise = fetchFn()
    .then((data) => {
      cache.set(key, { data, timestamp: Date.now(), promise: null })
      return data
    })
    .catch((err) => {
      cache.delete(key)
      throw err
    })

  cache.set(key, { ...(entry || {}), promise })
  return promise
}
// ──────────────────────────────────────────────────────────────────────────────

const readResponseBody = async (response) => {
  const text = await response.text()

  if (!text) return null

  try {
    return JSON.parse(text)
  } catch {
    return { message: text }
  }
}

const handleResponse = async (response) => {
  const body = await readResponseBody(response)

  if (!response.ok) {
    throw createApiError(response, body)
  }

  return body
}

const authFetchResponse = async (url, options = {}) => {
  const token = await getValidAccessToken()
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }

  let res = await fetch(url, { ...options, headers })
  const isApiResponse = () => new URL(res.url, window.location.origin).origin === API_ORIGIN
  if (res.status === 401 && !url.includes('/auth/refresh') && isApiResponse()) {
    const newToken = await refreshAccessToken()
    if (newToken) {
      const retryHeaders = {
        'Content-Type': 'application/json',
        ...options.headers,
        Authorization: `Bearer ${newToken}`,
      }
      res = await fetch(url, { ...options, headers: retryHeaders })
    } else {
      clearAuth()
      throw {
        __normalizedApiError: true,
        message: 'Session expired. Please log in again.',
        status: 401,
      }
    }
  }

  if (res.status === 401 && isApiResponse()) {
    clearAuth()
    throw {
      __normalizedApiError: true,
      message: 'Session expired. Please log in again.',
      status: 401,
    }
  }

  return res
}

const authFetch = async (url, options = {}) => {
  const res = await authFetchResponse(url, options)
  return handleResponse(res)
}

const optionalAuthFetch = async (url, options = {}) => {
  const makeRequest = (token) => {
    const headers = { ...options.headers }
    delete headers.Authorization
    delete headers.authorization
    if (token) headers.Authorization = `Bearer ${token}`
    return requestFetch(url, { ...options, headers })
  }

  const token = await getValidAccessToken()
  let response = await makeRequest(token)
  if (response.status === 401) {
    const errorBody = await readResponseBody(response.clone())
    if (errorBody?.code === 'OPTIONAL_AUTH_INVALID') {
      const refreshedToken = await refreshAccessToken()
      if (refreshedToken) {
        response = await makeRequest(refreshedToken)
      } else {
        clearAuth()
        response = await makeRequest(null)
      }
    }
  }

  return response
}

const triggerAttachmentDownload = (blob, filename) => {
  const safeFilename = String(filename || 'attachment')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .trim() || 'attachment'
  const blobUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = blobUrl
  link.download = safeFilename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
}

export const api = {
  // ── Cached static catalog endpoints ──────────────────────────────────────
  getProducts: () => cachedFetch('products', () => fetch(`${API_URL}/products`).then(handleResponse)),
  getProductById: (id) => cachedFetch(`product:${id}`, () => fetch(`${API_URL}/products/${id}`).then(handleResponse)),
  getCategories: () => cachedFetch('categories', () => fetch(`${API_URL}/categories`).then(handleResponse)),
  getProjects: () => cachedFetch('projects', () => fetch(`${API_URL}/projects`).then(handleResponse)),
  getProjectById: (id) => cachedFetch(`project:${id}`, () => fetch(`${API_URL}/projects/${id}`).then(handleResponse)),

  sendContactMessage: (data, turnstileToken, elapsedMs) => requestFetch(`${API_URL}/contact`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Turnstile-Token': turnstileToken,
      'X-Form-Elapsed-Ms': String(elapsedMs),
    },
    body: JSON.stringify(data),
  }).then(handleResponse),

  sendQuoteRequest: (data, turnstileToken, elapsedMs) => {
    const isFormData = data instanceof FormData
    return optionalAuthFetch(`${API_URL}/quotes`, {
      method: 'POST',
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        'X-Turnstile-Token': turnstileToken,
        'X-Form-Elapsed-Ms': String(elapsedMs),
      },
      body: isFormData ? data : JSON.stringify(data),
    }).then(handleResponse)
  },

  sendVisitRequest: (data, turnstileToken, elapsedMs) => {
    const isFormData = data instanceof FormData
    return optionalAuthFetch(`${API_URL}/visits`, {
      method: 'POST',
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        'X-Turnstile-Token': turnstileToken,
        'X-Form-Elapsed-Ms': String(elapsedMs),
      },
      body: isFormData ? data : JSON.stringify(data),
    }).then(handleResponse)
  },

  sendBOQRequest: (data, turnstileToken, elapsedMs) => {
    // Always FormData (multi-file upload)
    return optionalAuthFetch(`${API_URL}/boq`, {
      method: 'POST',
      headers: {
        'X-Turnstile-Token': turnstileToken,
        'X-Form-Elapsed-Ms': String(elapsedMs),
      },
      body: data,
    }).then(handleResponse)
  },

  register: (data, turnstileToken) => fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Turnstile-Token': turnstileToken,
    },
    body: JSON.stringify(data),
  }).then(async (res) => {
    const body = await readResponseBody(res)
    if (!res.ok) throw createApiError(res, body)
    if (body.accessToken && body.refreshToken) {
      saveTokens(body.accessToken, body.refreshToken)
      saveUser(body.user)
    }
    return body
  }),

  verifyEmail: (email, code) => fetch(`${API_URL}/auth/verify-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, code }),
  }).then(async (res) => {
    const body = await readResponseBody(res)
    if (!res.ok) throw createApiError(res, body)
    if (body.accessToken && body.refreshToken && body.user) {
      saveTokens(body.accessToken, body.refreshToken)
      saveUser(body.user)
    }
    return body
  }),

  resendVerification: (email) => fetch(`${API_URL}/auth/resend-verification`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  }).then(handleResponse),

  login: (email, password) => fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  }).then(async (res) => {
    const body = await readResponseBody(res)
    if (!res.ok) throw createApiError(res, body)
    saveTokens(body.accessToken, body.refreshToken)
    saveUser(body.user)
    return body
  }),

  logout: () => authFetch(`${API_URL}/auth/logout`, { method: 'POST' })
    .finally(() => clearAuth()),

  forgotPassword: (email, turnstileToken) => fetch(`${API_URL}/auth/forgot-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Turnstile-Token': turnstileToken,
    },
    body: JSON.stringify({ email }),
  }).then(handleResponse),

  resetPassword: (token, newPassword) => fetch(`${API_URL}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, newPassword }),
  }).then(handleResponse),

  changePassword: (currentPassword, newPassword) => authFetch(`${API_URL}/auth/change-password`, {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  }),

  getMe: () => authFetch(`${API_URL}/users/me`),
  updateProfile: (data) => authFetch(`${API_URL}/users/me`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  }),

  getSavedProducts: () => authFetch(`${API_URL}/users/me/saved-products`),
  checkSaved: (productId) => authFetch(`${API_URL}/users/me/saved-products/${productId}/check`),
  saveProduct: (productId) => authFetch(`${API_URL}/users/me/saved-products/${productId}`, { method: 'POST' }),
  unsaveProduct: (productId) => authFetch(`${API_URL}/users/me/saved-products/${productId}`, { method: 'DELETE' }),

  getMyQuotes: () => authFetch(`${API_URL}/users/me/quotes`),
  getMyVisits: () => authFetch(`${API_URL}/users/me/visits`),
  getMyBOQs: () => authFetch(`${API_URL}/users/me/boq`),
  downloadAttachment: async (attachment) => {
    const url = new URL(attachment?.download_path, `${API_URL}/`)
    const apiBase = new URL(API_URL, window.location.origin)
    const apiPath = apiBase.pathname.replace(/\/+$/, '')
    if (
      url.origin !== apiBase.origin ||
      !url.pathname.startsWith(`${apiPath}/attachments/`) ||
      !url.pathname.endsWith('/download')
    ) {
      throw new Error('Attachment download path is invalid')
    }

    const response = await authFetchResponse(url.toString(), { method: 'GET' })
    if (!response.ok) {
      await handleResponse(response)
      return
    }

    triggerAttachmentDownload(await response.blob(), attachment.original_filename)
  },

  // ── Support Conversations ──────────────────────────────────────────────────
  // Customer endpoints
  createConversation: (data) => authFetch(`${API_URL}/conversations`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  getMyConversations: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return authFetch(`${API_URL}/conversations${qs ? `?${qs}` : ''}`)
  },

  getUnseenConversationReplies: () => authFetch(`${API_URL}/conversations/unseen-replies`),

  getConversationById: (id) => authFetch(`${API_URL}/conversations/${id}`),

  getConversationMessages: (id, params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
    )
    const qs = new URLSearchParams(cleanParams).toString()
    return authFetch(`${API_URL}/conversations/${id}/messages${qs ? `?${qs}` : ''}`)
  },

  sendConversationMessage: (id, data) => authFetch(`${API_URL}/conversations/${id}/messages`, {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  editConversationMessage: (conversationId, messageId, content, expectedEditedAt) =>
    authFetch(`${API_URL}/conversations/${conversationId}/messages/${messageId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        content,
        expected_edited_at: expectedEditedAt ?? null,
      }),
    }),

  closeConversation: (id) => authFetch(`${API_URL}/conversations/${id}/close`, { method: 'PATCH' }),

  reopenConversation: (id) => authFetch(`${API_URL}/conversations/${id}/reopen`, { method: 'PATCH' }),

  getLocalizedField: (obj, field, lang) => {
    if (!obj) return ''
    const fieldName = `${field}_${lang}`
    return obj[fieldName] || obj[`${field}_en`] || obj[field] || ''
  },
}
