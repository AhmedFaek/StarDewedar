import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import {
  createPreviewEntries,
  formatAttachmentSize,
  isImageAttachment,
  mergeAttachmentFiles,
  revokePreviewEntries,
} from './useAttachmentPreviews.js'
import { validateBOQFile, validateUploadFile } from '../utils/fileValidation.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const srcDir = resolve(__dirname, '..')

const makeFile = ({ name, size = 1024, type = '', lastModified = 1000 }) => ({
  name,
  size,
  type,
  lastModified,
})

test('createPreviewEntries generates object URLs only for images and revokes all generated URLs', () => {
  const createdUrls = []
  const revokedUrls = []
  const createUrl = (file) => {
    const url = `blob:mock/${file.name}`
    createdUrls.push(url)
    return url
  }
  const revokeUrl = (url) => {
    revokedUrls.push(url)
  }

  const files = [
    makeFile({ name: 'panel.jpg', size: 2048, type: 'image/jpeg' }),
    makeFile({ name: 'blueprint.pdf', size: 4096, type: 'application/pdf' }),
    makeFile({ name: 'site.png', size: 1500, type: 'image/png' }),
    makeFile({ name: 'schedule.xlsx', size: 8192, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
  ]

  const entries = createPreviewEntries(files, createUrl)
  assert.equal(entries.length, 4)
  assert.equal(entries[0].isImage, true)
  assert.equal(entries[0].previewUrl, 'blob:mock/panel.jpg')
  assert.equal(entries[0].extension, 'JPG')
  assert.equal(entries[1].isImage, false)
  assert.equal(entries[1].previewUrl, null)
  assert.equal(entries[1].extension, 'PDF')
  assert.equal(entries[2].isImage, true)
  assert.equal(entries[2].previewUrl, 'blob:mock/site.png')
  assert.equal(entries[3].isImage, false)
  assert.equal(entries[3].extension, 'XLSX')

  assert.deepEqual(createdUrls, ['blob:mock/panel.jpg', 'blob:mock/site.png'])

  revokePreviewEntries(entries, revokeUrl)
  assert.deepEqual(revokedUrls, createdUrls)
})

test('isImageAttachment detects JPEG/PNG by MIME or extension fallback', () => {
  assert.equal(isImageAttachment(makeFile({ name: 'a.jpg', type: 'image/jpeg' })), true)
  assert.equal(isImageAttachment(makeFile({ name: 'b.png', type: '' })), true)
  assert.equal(isImageAttachment(makeFile({ name: 'c.pdf', type: 'application/pdf' })), false)
  assert.equal(isImageAttachment(makeFile({ name: 'd.xlsx', type: '' })), false)
})

test('formatAttachmentSize formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatAttachmentSize(512), '512 B')
  assert.equal(formatAttachmentSize(2048), '2.0 KB')
  assert.equal(formatAttachmentSize(2 * 1024 * 1024), '2.0 MB')
})

test('Quote/Visit single-file merge supports valid image/PDF, replaces existing, and rejects invalid/oversized files', () => {
  const img1 = makeFile({ name: 'photo1.jpg', size: 100_000, type: 'image/jpeg' })
  const pdf1 = makeFile({ name: 'spec.pdf', size: 500_000, type: 'application/pdf' })
  const dwg = makeFile({ name: 'drawing.dwg', size: 50_000, type: 'application/acad' })
  const huge = makeFile({ name: 'huge.png', size: 11 * 1024 * 1024, type: 'image/png' })

  const first = mergeAttachmentFiles({
    existingFiles: [],
    incomingFiles: [img1],
    multiple: false,
    maxFiles: 1,
    validateFile: validateUploadFile,
  })
  assert.equal(first.changed, true)
  assert.equal(first.errors.length, 0)
  assert.deepEqual(first.files, [img1])

  // Replacing with PDF
  const replaced = mergeAttachmentFiles({
    existingFiles: first.files,
    incomingFiles: [pdf1],
    mode: 'replace',
    multiple: false,
    maxFiles: 1,
    validateFile: validateUploadFile,
  })
  assert.equal(replaced.changed, true)
  assert.deepEqual(replaced.files, [pdf1])

  // Invalid DWG rejected without losing existing valid file
  const invalidDwg = mergeAttachmentFiles({
    existingFiles: replaced.files,
    incomingFiles: [dwg],
    multiple: false,
    maxFiles: 1,
    validateFile: validateUploadFile,
  })
  assert.equal(invalidDwg.changed, false)
  assert.equal(invalidDwg.errors.length, 1)
  assert.deepEqual(invalidDwg.files, [pdf1])

  // Oversized > 10MB rejected
  const oversized = mergeAttachmentFiles({
    existingFiles: replaced.files,
    incomingFiles: [huge],
    multiple: false,
    maxFiles: 1,
    validateFile: validateUploadFile,
  })
  assert.equal(oversized.changed, false)
  assert.equal(oversized.errors.length, 1)
  assert.deepEqual(oversized.files, [pdf1])
})

test('BOQ supporting_docs multi-file merge appends, deduplicates, enforces 5-file cap, and rejects images/oversized', () => {
  const f1 = makeFile({ name: 'boq1.pdf', size: 1000, type: 'application/pdf', lastModified: 1 })
  const f2 = makeFile({ name: 'boq2.xlsx', size: 2000, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', lastModified: 2 })
  const f3 = makeFile({ name: 'boq3.csv', size: 3000, type: 'text/csv', lastModified: 3 })
  const f4 = makeFile({ name: 'boq4.xls', size: 4000, type: 'application/vnd.ms-excel', lastModified: 4 })
  const f5 = makeFile({ name: 'boq5.pdf', size: 5000, type: 'application/pdf', lastModified: 5 })
  const f6 = makeFile({ name: 'boq6.pdf', size: 6000, type: 'application/pdf', lastModified: 6 })
  const img = makeFile({ name: 'photo.jpg', size: 1000, type: 'image/jpeg', lastModified: 7 })
  const huge = makeFile({ name: 'giant.pdf', size: 21 * 1024 * 1024, type: 'application/pdf', lastModified: 8 })

  const step1 = mergeAttachmentFiles({
    existingFiles: [],
    incomingFiles: [f1, f2, f1], // duplicate in same batch
    multiple: true,
    maxFiles: 5,
    validateFile: validateBOQFile,
  })
  assert.deepEqual(step1.files, [f1, f2])
  assert.equal(step1.errors.length, 0)

  // Appending existing f2 + new f3, f4, f5, f6 (exceeds 5) + invalid image + oversized
  const step2 = mergeAttachmentFiles({
    existingFiles: step1.files,
    incomingFiles: [f2, f3, f4, f5, f6, img, huge],
    mode: 'append',
    multiple: true,
    maxFiles: 5,
    validateFile: validateBOQFile,
  })
  assert.equal(step2.files.length, 5)
  assert.deepEqual(step2.files, [f1, f2, f3, f4, f5])
  assert.equal(step2.errors.length, 3) // img invalid, huge >20MB, max 5 exceeded

  // Replace mode swaps entire list
  const step3 = mergeAttachmentFiles({
    existingFiles: step2.files,
    incomingFiles: [f6],
    mode: 'replace',
    multiple: true,
    maxFiles: 5,
    validateFile: validateBOQFile,
  })
  assert.deepEqual(step3.files, [f6])
  assert.equal(step3.errors.length, 0)
})

test('BOQ, Quote, and Visit forms preserve exact FormData field names, reset state on success, and stay mounted across tab switches', () => {
  const boqSrc = readFileSync(resolve(srcDir, 'components/sections/BOQFormSection.jsx'), 'utf8')
  const quoteSrc = readFileSync(resolve(srcDir, 'components/sections/QuoteForm.jsx'), 'utf8')
  const visitSrc = readFileSync(resolve(srcDir, 'components/sections/VisitFormSection.jsx'), 'utf8')
  const requestSrc = readFileSync(resolve(srcDir, 'pages/Request.jsx'), 'utf8')

  // FormData field contracts
  assert.match(boqSrc, /payload\.append\('boq_file',\s*boqFile\)/)
  assert.match(boqSrc, /payload\.append\('supporting_docs',\s*file\)/)
  assert.match(quoteSrc, /formDataToSend\.append\('file',\s*formData\.file_url\)/)
  assert.match(visitSrc, /payload\.append\('file',\s*file\)/)

  // Reset on success
  assert.match(boqSrc, /setBoqFile\(null\)/)
  assert.match(boqSrc, /setSupportingFiles\(\[\]\)/)
  assert.match(quoteSrc, /file_url:\s*null/)
  assert.match(visitSrc, /setFile\(null\)/)

  // Stay mounted in Request.jsx for tab-switch state preservation
  assert.match(requestSrc, /<QuoteForm productId=\{productId\} visible=\{activeType === 'quote'\} \/>/)
  assert.match(requestSrc, /<BOQFormSection visible=\{activeType === 'boq'\} \/>/)
  assert.match(requestSrc, /<VisitFormSection visible=\{activeType === 'visit'\} \/>/)
})

test('EN and AR locales contain all attachment preview keys and accurate Quote PDF/JPG/PNG label', () => {
  const en = JSON.parse(readFileSync(resolve(srcDir, 'locales/en.json'), 'utf8'))
  const ar = JSON.parse(readFileSync(resolve(srcDir, 'locales/ar.json'), 'utf8'))

  assert.equal(en.requestQuote.fileUpload, 'Technical Blueprints (PDF/JPG/PNG)')
  assert.equal(ar.requestQuote.fileUpload, 'المخططات الفنية (PDF/JPG/PNG)')

  for (const key of ['selectedCount', 'replaceFile', 'clearAll', 'previewUnavailable', 'imageAlt', 'removeFile']) {
    assert.ok(en.fileValidation[key], `Missing EN key fileValidation.${key}`)
    assert.ok(ar.fileValidation[key], `Missing AR key fileValidation.${key}`)
  }
})
