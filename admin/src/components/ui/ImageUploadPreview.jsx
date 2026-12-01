import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png'])
const ALLOWED_EXTENSIONS = /\.(jpe?g|png)$/i
const DEFAULT_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024 // 10 MiB

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return ''
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`
  return `${(kb / 1024).toFixed(1)} MB`
}

function isAllowedImageFile(file) {
  if (!file) return false
  if (file.type) {
    return ALLOWED_MIME_TYPES.has(file.type.toLowerCase())
  }
  return ALLOWED_EXTENSIONS.test(file.name || '')
}

export function ImageUploadPreview({
  mode = 'create',
  selectedFiles = [],
  onFilesChange,
  existingImages = [],
  maxFiles = 5,
  maxFileSizeBytes = DEFAULT_MAX_FILE_SIZE_BYTES,
  accept = '.jpg,.jpeg,.png,image/jpeg,image/png',
  disabled = false,
  inputName,
  uploadLabel,
  limitsText,
  selectedCountText,
  savedTitle,
  emptySavedText,
  className = '',
}) {
  const { t } = useTranslation()
  const inputRef = useRef(null)
  const selectionModeRef = useRef('append')
  const [previews, setPreviews] = useState([])
  const [validationError, setValidationError] = useState('')
  const [failedKeys, setFailedKeys] = useState(() => new Set())

  // Generate object URLs for selected files and always revoke on change/unmount
  useEffect(() => {
    if (mode !== 'create' || !selectedFiles.length) {
      setPreviews([])
      return undefined
    }

    const generated = selectedFiles.map((file, index) => ({
      key: `${file.name}-${file.size}-${file.lastModified}-${index}`,
      file,
      url: URL.createObjectURL(file),
    }))

    setPreviews(generated)

    return () => {
      generated.forEach((item) => URL.revokeObjectURL(item.url))
    }
  }, [mode, selectedFiles])

  // Reset failed image tracking when saved images or selected files change
  useEffect(() => {
    setFailedKeys(new Set())
  }, [existingImages, selectedFiles, mode])

  // Clear validation error when switching modes or clearing selection
  useEffect(() => {
    if (!selectedFiles.length && mode === 'edit') {
      setValidationError('')
    }
  }, [mode, selectedFiles.length])

  const resetFileInput = () => {
    if (inputRef.current) {
      inputRef.current.value = ''
    }
  }

  const handleFileSelection = (event) => {
    const incoming = Array.from(event.target.files || [])
    const selectionMode = selectionModeRef.current
    selectionModeRef.current = 'append'
    resetFileInput()

    if (!incoming.length) return

    const validFiles = []
    let hasInvalidType = false
    let hasOversized = false

    for (const file of incoming) {
      if (!isAllowedImageFile(file)) {
        hasInvalidType = true
        continue
      }
      if (file.size > maxFileSizeBytes) {
        hasOversized = true
        continue
      }
      validFiles.push(file)
    }

    const baseFiles = selectionMode === 'replace' ? [] : selectedFiles
    const combinedFiles = [...baseFiles, ...validFiles]
    const exceedsMaxCount = combinedFiles.length > maxFiles
    const acceptedFiles = exceedsMaxCount ? combinedFiles.slice(0, maxFiles) : combinedFiles

    if (hasInvalidType) {
      setValidationError(t('imagePreview.invalid_type'))
    } else if (hasOversized) {
      setValidationError(t('imagePreview.file_too_large'))
    } else if (exceedsMaxCount) {
      setValidationError(t('imagePreview.max_files_exceeded', { max: maxFiles }))
    } else {
      setValidationError('')
    }

    if (validFiles.length > 0) {
      onFilesChange?.(acceptedFiles)
    }
  }

  const handleRemoveFile = (indexToRemove) => {
    const nextFiles = selectedFiles.filter((_, idx) => idx !== indexToRemove)
    setValidationError('')
    resetFileInput()
    onFilesChange?.(nextFiles)
  }

  const handleClearAll = () => {
    setValidationError('')
    resetFileInput()
    onFilesChange?.([])
  }

  const handleTriggerAppend = () => {
    if (disabled) return
    selectionModeRef.current = 'append'
    inputRef.current?.click()
  }

  const handleTriggerReplace = () => {
    if (disabled) return
    selectionModeRef.current = 'replace'
    inputRef.current?.click()
  }

  const markImageFailed = (key) => {
    setFailedKeys((prev) => {
      const next = new Set(prev)
      next.add(key)
      return next
    })
  }

  // Edit mode: read-only saved cloud gallery
  if (mode === 'edit') {
    const validSaved = Array.isArray(existingImages)
      ? existingImages.filter((img) => Boolean(img?.image_url || img?.url))
      : []

    return (
      <div className={`space-y-3 ${className}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="admin-form-label text-tertiary">
            {savedTitle || t('imagePreview.saved_images_title')}
          </span>
          {validSaved.length > 0 && (
            <span className="admin-badge-text uppercase text-secondary">
              {t('imagePreview.saved_count', { count: validSaved.length })}
            </span>
          )}
        </div>

        {validSaved.length === 0 ? (
          <div className="flex items-center gap-3 border border-dashed border-surface-variant bg-surface-container-low p-4 text-secondary">
            <span className="material-symbols-outlined text-xl text-slate-400" aria-hidden="true">
              hide_image
            </span>
            <p className="admin-card-desc text-secondary">
              {emptySavedText || t('imagePreview.no_saved_images')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {validSaved.map((img, index) => {
              const src = img.image_url || img.url
              const key = img.id || `${src}-${index}`
              const isBroken = failedKeys.has(key)

              return (
                <div
                  key={key}
                  className="group relative overflow-hidden border border-surface-variant bg-surface-container-low"
                >
                  <div className="aspect-square w-full overflow-hidden bg-slate-100">
                    {isBroken ? (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-slate-400">
                        <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                          broken_image
                        </span>
                        <span className="admin-meta-sub">{t('imagePreview.load_failed')}</span>
                      </div>
                    ) : (
                      <img
                        src={src}
                        alt={t('imagePreview.saved_image_alt', { index: index + 1 })}
                        loading="lazy"
                        onError={() => markImageFailed(key)}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  // Create mode: upload picker + live local previews + remove/replace controls
  return (
    <div className={`space-y-4 ${className}`}>
      <input
        ref={inputRef}
        type="file"
        name={inputName}
        className="hidden"
        accept={accept}
        multiple={maxFiles > 1}
        onChange={handleFileSelection}
        disabled={disabled}
      />

      <button
        type="button"
        onClick={handleTriggerAppend}
        disabled={disabled}
        className={`block w-full cursor-pointer border-2 border-dashed border-surface-variant bg-surface-container-low p-6 text-center transition-all hover:border-tertiary ${
          disabled ? 'pointer-events-none opacity-50' : ''
        }`}
      >
        <span className="material-symbols-outlined mb-2 block text-tertiary" aria-hidden="true">
          add_a_photo
        </span>
        <span className="admin-badge-text block uppercase text-secondary">
          {selectedFiles.length > 0 && selectedCountText
            ? selectedCountText
            : uploadLabel || t('imagePreview.select_images')}
        </span>
        {limitsText && (
          <span className="admin-card-desc mt-2 block text-secondary">{limitsText}</span>
        )}
      </button>

      {validationError && (
        <p role="alert" className="border border-error/40 bg-error-container px-3 py-2 admin-card-desc font-medium text-on-error-container">
          {validationError}
        </p>
      )}

      {previews.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="admin-card-label uppercase text-secondary">
              {t('imagePreview.preview_count', { count: previews.length, max: maxFiles })}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleTriggerReplace}
                disabled={disabled}
                className="inline-flex items-center gap-1 admin-card-label uppercase text-primary transition-colors hover:text-tertiary disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  swap_horiz
                </span>
                {t('imagePreview.replace_images')}
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                disabled={disabled}
                className="inline-flex items-center gap-1 admin-card-label uppercase text-error transition-opacity hover:opacity-75 disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  delete_sweep
                </span>
                {t('imagePreview.clear_all')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {previews.map((item, index) => {
              const isBroken = failedKeys.has(item.key)
              return (
                <div
                  key={item.key}
                  className="group relative overflow-hidden border border-surface-variant bg-surface-container-low"
                >
                  <div className="aspect-square w-full overflow-hidden bg-slate-100">
                    {isBroken ? (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-slate-400">
                        <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                          broken_image
                        </span>
                        <span className="admin-meta-sub">{t('imagePreview.load_failed')}</span>
                      </div>
                    ) : (
                      <img
                        src={item.url}
                        alt={item.file.name || t('imagePreview.selected_image_alt', { index: index + 1 })}
                        onError={() => markImageFailed(item.key)}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveFile(index)}
                    disabled={disabled}
                    aria-label={t('imagePreview.remove_image_aria', { name: item.file.name })}
                    title={t('imagePreview.remove_image')}
                    className="absolute end-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/75 text-white transition-colors hover:bg-error disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-sm leading-none" aria-hidden="true">
                      close
                    </span>
                  </button>

                  <div className="border-t border-surface-variant bg-white px-2 py-1.5">
                    <p className="truncate admin-meta-sub font-medium text-on-surface" title={item.file.name}>
                      {item.file.name}
                    </p>
                    <p className="admin-meta-sub font-mono text-secondary">
                      {formatFileSize(item.file.size)}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

export default ImageUploadPreview

