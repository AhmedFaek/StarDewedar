import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DRAFT_TTL_MS,
  GUEST_DRAFT_TTL_MS,
  buildDraftKey,
  saveRequestDraft,
  loadRequestDraft,
  clearRequestDraft,
  clearAllRequestDrafts,
} from './requestDrafts.js'

function createMemoryStorage() {
  const map = new Map()
  return {
    get length() {
      return map.size
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null
    },
    setItem(key, value) {
      map.set(key, String(value))
    },
    removeItem(key) {
      map.delete(key)
    },
  }
}

test('requestDrafts: save -> refresh -> restore strips Turnstile token and keeps two forms separate', () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000

  const quoteSave = saveRequestDraft(
    'quote',
    {
      first_name: 'Ahmed',
      last_name: 'Khaled',
      email: 'ahmed@example.com',
      phone: '01012345678',
      details: '400A distribution board',
      turnstileToken: 'secret-cf-token',
      sdc_ref: 'honeypot',
    },
    { userId: 'user-1', now, storage }
  )
  assert.equal(quoteSave.ok, true)

  const boqSave = saveRequestDraft(
    'boq',
    {
      project_name: '10th of Ramadan Substation',
      project_type: 'industrial',
    },
    { userId: 'user-1', now, storage }
  )
  assert.equal(boqSave.ok, true)

  const restoredQuote = loadRequestDraft('quote', { userId: 'user-1', now: now + 5000, storage })
  assert.equal(restoredQuote.data.first_name, 'Ahmed')
  assert.equal(restoredQuote.data.email, 'ahmed@example.com')
  assert.equal(restoredQuote.data.phone, '01012345678')
  assert.equal(restoredQuote.data.details, '400A distribution board')
  assert.equal('turnstileToken' in restoredQuote.data, false)
  assert.equal('sdc_ref' in restoredQuote.data, false)

  const restoredBoq = loadRequestDraft('boq', { userId: 'user-1', now: now + 5000, storage })
  assert.equal(restoredBoq.data.project_name, '10th of Ramadan Substation')
  assert.equal('first_name' in restoredBoq.data, false)
})

test('requestDrafts: guest drafts strip email/phone/whatsapp and expire after 3 days', () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000

  saveRequestDraft(
    'visit',
    {
      factory_name: 'Northern Works',
      name: 'Guest Engineer',
      email: 'guest@example.com',
      phone: '01012345678',
      phone_number: '01012345678',
      whatsapp_number: '01112345678',
      details: 'Switchgear inspection',
    },
    { userId: 'guest', now, storage }
  )

  const rawStored = JSON.parse(storage.getItem(buildDraftKey('visit', 'guest')))
  assert.equal('email' in rawStored.data, false)
  assert.equal('phone' in rawStored.data, false)
  assert.equal('phone_number' in rawStored.data, false)
  assert.equal('whatsapp_number' in rawStored.data, false)
  assert.equal(rawStored.data.factory_name, 'Northern Works')

  // Still valid at 2 days
  const beforeExpiry = loadRequestDraft('visit', {
    userId: 'guest',
    now: now + GUEST_DRAFT_TTL_MS - 1000,
    storage,
  })
  assert.equal(beforeExpiry.data.factory_name, 'Northern Works')

  // Expired after 3 days
  const afterExpiry = loadRequestDraft('visit', {
    userId: 'guest',
    now: now + GUEST_DRAFT_TTL_MS + 1000,
    storage,
  })
  assert.equal(afterExpiry, null)
  assert.equal(storage.getItem(buildDraftKey('visit', 'guest')), null)
})

test('requestDrafts: logged-in user drafts keep 14-day TTL and auto-remove after expiry', () => {
  const storage = createMemoryStorage()
  const now = 1_700_000_000_000

  saveRequestDraft('visit', { factory_name: 'Delta Steel', email: 'user@example.com' }, { userId: 'user-7', now, storage })
  const stillValidAt10Days = loadRequestDraft('visit', {
    userId: 'user-7',
    now: now + 10 * 24 * 60 * 60 * 1000,
    storage,
  })
  assert.equal(stillValidAt10Days.data.factory_name, 'Delta Steel')
  assert.equal(stillValidAt10Days.data.email, 'user@example.com')

  const expired = loadRequestDraft('visit', {
    userId: 'user-7',
    now: now + DRAFT_TTL_MS + 1000,
    storage,
  })
  assert.equal(expired, null)
  assert.equal(storage.getItem(buildDraftKey('visit', 'user-7')), null)
})

test('requestDrafts: discard and clearAllRequestDrafts (logout) remove stored drafts cleanly', () => {
  const storage = createMemoryStorage()
  saveRequestDraft('quote', { details: 'Quote A' }, { userId: 'u1', storage })
  saveRequestDraft('boq', { project_name: 'BOQ B' }, { userId: 'u1', storage })
  storage.setItem('unrelated_key', 'keep-me')

  clearRequestDraft('quote', { userId: 'u1', storage })
  assert.equal(loadRequestDraft('quote', { userId: 'u1', storage }), null)
  assert.notEqual(loadRequestDraft('boq', { userId: 'u1', storage }), null)

  clearAllRequestDrafts({ storage })
  assert.equal(loadRequestDraft('boq', { userId: 'u1', storage }), null)
  assert.equal(storage.getItem('unrelated_key'), 'keep-me')
})

test('requestDrafts: handles storage quota errors gracefully without throwing', () => {
  const quotaStorage = {
    setItem() {
      const err = new Error('Quota exceeded')
      err.name = 'QuotaExceededError'
      throw err
    },
    getItem() {
      return null
    },
    removeItem() {},
  }

  const res = saveRequestDraft('quote', { details: 'Test' }, { storage: quotaStorage })
  assert.equal(res.ok, false)
  assert.equal(res.error, 'QUOTA_EXCEEDED')
})

test('requestDrafts: EN and AR locale files include draft messages', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url))
  const en = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../locales/en.json'), 'utf8'))
  const ar = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../locales/ar.json'), 'utf8'))

  for (const key of ['draftRestored', 'draftNoAttachments', 'discardDraft', 'draftSavedAt', 'draftStorageFailed']) {
    assert.ok(en.requestPage?.[key], `en.json missing requestPage.${key}`)
    assert.ok(ar.requestPage?.[key], `ar.json missing requestPage.${key}`)
  }
})
