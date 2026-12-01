import { useEffect, useState } from 'react'

const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png'])
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png'])

export function getFileExtension(file) {
  const name = file?.name || ''
  const dotIndex = name.lastIndexOf('.')
  if (dotIndex < 0) return ''
  return name.slice(dotIndex).toLowerCase()
}

export function isImageAttachment(file) {
  if (!file) return false
  if (file.type && IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    return true
  }
  return IMAGE_EXTENSIONS.has(getFileExtension(file))
}

export function formatAttachmentSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return ''
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`
  return `${(kb / 1024).toFixed(1)} MB`
}

export function getAttachmentKey(file, index = 0) {
  return `${file?.name || 'file'}-${file?.size || 0}-${file?.lastModified || 0}-${index}`
}

export function isSameFile(a, b) {
  if (!a || !b) return false
  return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified
}

/**
 * Pure helper to validate, deduplicate, and merge/replace incoming files.
 */
export function mergeAttachmentFiles({
  existingFiles = [],
  incomingFiles = [],
  mode = 'append',
  multiple = false,
  maxFiles = 1,
  validateFile,
  t,
}) {
  const errors = []
  const validFiles = []

  for (const file of incomingFiles) {
    if (typeof validateFile === 'function') {
      const result = validateFile(file, t)
      if (!result?.valid) {
        errors.push(multiple ? `${file.name}: ${result.error}` : result.error)
        continue
      }
    }
    validFiles.push(file)
  }

  if (!multiple || maxFiles <= 1) {
    return {
      files: validFiles.length > 0 ? [validFiles[0]] : existingFiles,
      errors,
      changed: validFiles.length > 0,
    }
  }

  const baseFiles = mode === 'replace' ? [] : existingFiles
  const uniqueIncoming = validFiles.filter((file, index) => {
    const alreadyInBase = baseFiles.some((existing) => isSameFile(existing, file))
    const duplicateInBatch = validFiles.findIndex((candidate) => isSameFile(candidate, file)) !== index
    return !alreadyInBase && !duplicateInBatch
  })

  const availableSlots = Math.max(0, maxFiles - baseFiles.length)
  const accepted = uniqueIncoming.slice(0, availableSlots)

  if (uniqueIncoming.length > availableSlots) {
    errors.push(
      typeof t === 'function'
        ? t('fileValidation.maxSupportingFiles', { max: maxFiles })
        : `Maximum ${maxFiles} files allowed.`
    )
  }

  const nextFiles = [...baseFiles, ...accepted]
  const changed = mode === 'replace' ? validFiles.length > 0 : accepted.length > 0

  return {
    files: changed ? nextFiles : existingFiles,
    errors,
    changed,
  }
}

export function createPreviewEntries(files = [], createObjectUrl = (f) => URL.createObjectURL(f)) {
  return files.map((file, index) => {
    const isImage = isImageAttachment(file)
    const ext = getFileExtension(file).replace('.', '').toUpperCase()
    return {
      key: getAttachmentKey(file, index),
      file,
      isImage,
      extension: ext || 'FILE',
      sizeLabel: formatAttachmentSize(file.size),
      previewUrl: isImage ? createObjectUrl(file) : null,
    }
  })
}

export function revokePreviewEntries(entries = [], revokeObjectUrl = (url) => URL.revokeObjectURL(url)) {
  entries.forEach((entry) => {
    if (entry?.previewUrl) {
      revokeObjectUrl(entry.previewUrl)
    }
  })
}

/**
 * React hook that manages browser Object URLs for selected image files
 * and revokes them automatically on change, reset, or unmount.
 */
export function useAttachmentPreviews(files = []) {
  const [entries, setEntries] = useState([])

  useEffect(() => {
    if (!Array.isArray(files) || files.length === 0) {
      setEntries([])
      return undefined
    }

    const created = createPreviewEntries(files)
    setEntries(created)

    return () => {
      revokePreviewEntries(created)
    }
  }, [files])

  return entries
}

export default useAttachmentPreviews
