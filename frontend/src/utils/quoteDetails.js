export const QUOTE_MAX_DETAILS = 10000

export function getCustomProductPrefix(productId, customProductName = '') {
  if (productId !== 'custom') return ''
  const trimmed = String(customProductName || '').trim()
  if (!trimmed) return ''
  return `[Custom Product: ${trimmed}]\n`
}

export function getMaxQuoteDetailsLength(productId, customProductName = '', maxTotal = QUOTE_MAX_DETAILS) {
  const prefix = getCustomProductPrefix(productId, customProductName)
  return Math.max(0, maxTotal - prefix.length)
}

export function buildQuoteDetailsPayload(productId, customProductName = '', details = '', maxTotal = QUOTE_MAX_DETAILS) {
  const prefix = getCustomProductPrefix(productId, customProductName)
  const body = String(details || '')
  if (!prefix) {
    return body.slice(0, maxTotal)
  }
  const combined = body.startsWith(prefix) ? body : `${prefix}${body}`
  return combined.slice(0, maxTotal)
}
