import test from 'node:test'
import assert from 'node:assert/strict'
import {
  QUOTE_MAX_DETAILS,
  getCustomProductPrefix,
  getMaxQuoteDetailsLength,
  buildQuoteDetailsPayload,
} from './quoteDetails.js'

test('quoteDetails: subtracts [Custom Product: ...] prefix length from the 10,000 char limit', () => {
  const customName = 'Custom 800A Switchboard'
  const prefix = getCustomProductPrefix('custom', customName)
  assert.equal(prefix, '[Custom Product: Custom 800A Switchboard]\n')

  const remaining = getMaxQuoteDetailsLength('custom', customName)
  assert.equal(remaining, QUOTE_MAX_DETAILS - prefix.length)

  // Non-custom product gets full 10,000 characters
  assert.equal(getMaxQuoteDetailsLength('prod-123', customName), QUOTE_MAX_DETAILS)

  // Combined payload never exceeds 10,000 characters even with oversized details
  const payload = buildQuoteDetailsPayload('custom', customName, 'x'.repeat(10000))
  assert.equal(payload.length, QUOTE_MAX_DETAILS)
  assert.equal(payload.startsWith(prefix), true)
})
