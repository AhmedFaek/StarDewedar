import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import {
  DRAFT_TTL_MS,
  buildDraftKey,
  clearAllRequestDrafts,
  clearRequestDraft,
  loadRequestDraft,
  saveRequestDraft,
} from './requestDrafts.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const localesDir = resolve(__dirname, '../locales')

function createMockStorage({ throwOnSet = false } = {}) {
  const map = new Map()
  return {
    get length() {
      return map.size
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null
    },
    getItem(k) {
      return map.has(k) ? map.get(k) : null
    },
    setItem(k, v) {
      if (throwOnSet) {
        const err = new Error('Quota exceeded')
        err.name = 'QuotaExceededError'
        throw err
      }
      map.set(k, String(v))
    },
    removeItem(k) {
      map.delete(k)
    },
  }
}

test('requestDrafts: save -> refresh -> restore strips Turnstile token and keeps two forms separate', () => {
  const storage = createMockStorage()
  const now = 1_700_000_000_000

  const res1 = saveRequestDraft(
    'boq',
    { project_name: 'Plant A', turnstileToken: 'secret-token', boq_file: { name: 'a.pdf' } },
    { userId: 'u1', now, storage }
  )
  assert.equal(res1.ok, true)

  const res2 = saveRequestDraft(
    'visit',
    { factory_name: 'Steel Works', preferred_date: '2026-12-15', timeSlot: 'morning' },
    { userId: 'u1', now, storage }
  )
  assert.equal(res2.ok, true)

  const boqDraft = loadRequestDraft('boq', { userId: 'u1', now: now + 5000, storage })
  const visitDraft = loadRequestDraft('visit', { userId: 'u1', now: now + 5000, storage })

  assert.equal(boqDraft.data.project_name, 'Plant A')
  assert.equal(boqDraft.data.turnstileToken, undefined)
  assert.equal(boqDraft.data.boq_file, undefined)
  assert.equal(visitDraft.data.factory_name, 'Steel Works')
  assert.equal(visitDraft.data.timeSlot, 'morning')
})

test('requestDrafts: drafts expire after 14 days and are auto-removed', () => {
  const storage = createMockStorage()
  const now = 1_700_000_000_000
  saveRequestDraft('quote', { details: 'Panel specs' }, { userId: 'u2', now, storage })

  const expired = loadRequestDraft('quote', { userId: 'u2', now: now + DRAFT_TTL_MS + 1, storage })
  assert.equal(expired, null)
  assert.equal(storage.getItem(buildDraftKey('quote', 'u2')), null)
})

test('requestDrafts: discard and clearAllRequestDrafts (logout) remove stored drafts cleanly', () => {
  const storage = createMockStorage()
  saveRequestDraft('boq', { project_name: 'P1' }, { userId: 'u1', storage })
  saveRequestDraft('quote', { details: 'Q1' }, { userId: 'u1', storage })
  storage.setItem('unrelated_key', 'keep-me')

  clearRequestDraft('boq', { userId: 'u1', storage })
  assert.equal(loadRequestDraft('boq', { userId: 'u1', storage }), null)
  assert.notEqual(loadRequestDraft('quote', { userId: 'u1', storage }), null)

  clearAllRequestDrafts({ storage })
  assert.equal(loadRequestDraft('quote', { userId: 'u1', storage }), null)
  assert.equal(storage.getItem('unrelated_key'), 'keep-me')
})

test('requestDrafts: handles storage quota errors gracefully without throwing', () => {
  const storage = createMockStorage({ throwOnSet: true })
  const res = saveRequestDraft('boq', { project_name: 'Big' }, { userId: 'u1', storage })
  assert.equal(res.ok, false)
  assert.equal(res.error, 'QUOTA_EXCEEDED')
})

test('requestDrafts: EN and AR locale files include draft messages', () => {
  const en = JSON.parse(readFileSync(resolve(localesDir, 'en.json'), 'utf8'))
  const ar = JSON.parse(readFileSync(resolve(localesDir, 'ar.json'), 'utf8'))
  for (const key of ['saveAsDraft', 'draftSaved', 'draftSavedToast']) {
    assert.ok(en.requestPage[key], `Missing EN requestPage.${key}`)
    assert.ok(ar.requestPage[key], `Missing AR requestPage.${key}`)
  }
})

