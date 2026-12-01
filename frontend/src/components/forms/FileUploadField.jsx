import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Icon from '../shared/Icon'
import AttachmentPreviewList from './AttachmentPreviewList'
import { validateUploadFile } from '../../utils/fileValidation'
import { mergeAttachmentFiles, useAttachmentPreviews } from '../../hooks/useAttachmentPreviews'

export default function FileUploadField({
  label,
  name,
  files = [],
  onFilesChange,
  onChange,
  className = '',
  accept = '.pdf,.jpg,.jpeg,.png',
  required = false,
  optionalLabel = '',
  multiple = false,
  maxFiles = 1,
  validateFile = validateUploadFile,
  description,
  helperText,
  footerHint,
  icon = 'upload_file',
  error = '',
  disabled = false,
  id,
}) {
  const { t } = useTranslation()
  const inputRef = useRef(null)
  const selectionModeRef = useRef('append')
  const [validationErrors, setValidationErrors] = useState([])
  const [isDragging, setIsDragging] = useState(false)

  const inputId = id || name
  const normalizedFiles = Array.isArray(files) ? files : files ? [files] : []
  const previewItems = useAttachmentPreviews(normalizedFiles)
  const hasFiles = normalizedFiles.length > 0
  const isAtLimit = multiple && normalizedFiles.length >= maxFiles
  const isDropzoneDisabled = disabled || isAtLimit

  const resetInputValue = () => {
    if (inputRef.current) {
      inputRef.current.value = ''
    }
  }

  const processIncomingFiles = (incomingList, modeOverride) => {
    const incoming = Array.from(incomingList || [])
    const mode = modeOverride || selectionModeRef.current
    selectionModeRef.current = 'append'
    resetInputValue()

    if (!incoming.length) return

    const { files: nextFiles, errors, changed } = mergeAttachmentFiles({
      existingFiles: normalizedFiles,
      incomingFiles: incoming,
      mode,
      multiple,
      maxFiles,
      validateFile,
      t,
    })

    setValidationErrors(errors)

    if (changed) {
      onFilesChange?.(nextFiles)
    }
  }

  const handleInputChange = (e) => {
    if (onFilesChange) {
      processIncomingFiles(e.target.files)
    } else if (onChange) {
      const file = e.target.files?.[0]
      if (!file) {
        setValidationErrors([])
        onChange(e)
        return
      }
      const { valid, error: err } = validateFile(file, t)
      if (!valid) {
        setValidationErrors([err])
        resetInputValue()
        return
      }
      setValidationErrors([])
      onChange(e)
    }
  }

  const handleTriggerBrowse = () => {
    if (isDropzoneDisabled) return
    selectionModeRef.current = multiple ? 'append' : 'replace'
    inputRef.current?.click()
  }

  const handleTriggerReplace = () => {
    if (disabled) return
    selectionModeRef.current = 'replace'
    inputRef.current?.click()
  }

  const handleRemoveFile = (indexToRemove) => {
    const nextFiles = normalizedFiles.filter((_, idx) => idx !== indexToRemove)
    setValidationErrors([])
    resetInputValue()
    onFilesChange?.(nextFiles)
  }

  const handleClearAll = () => {
    setValidationErrors([])
    resetInputValue()
    onFilesChange?.([])
  }

  const handleDismissError = (indexToRemove) => {
    setValidationErrors((prev) => prev.filter((_, idx) => idx !== indexToRemove))
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    if (!isDropzoneDisabled && !isDragging) {
      setIsDragging(true)
    }
  }

  const handleDragLeave = (e) => {
    e.preventDefault()
    if (e.currentTarget.contains(e.relatedTarget)) return
    setIsDragging(false)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragging(false)
    if (isDropzoneDisabled) return
    if (e.dataTransfer?.files?.length) {
      processIncomingFiles(e.dataTransfer.files, multiple ? 'append' : 'replace')
    }
  }

  const hasError = Boolean(error) || validationErrors.length > 0

  return (
    <div className={`flex flex-col ${className}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="font-headline font-semibold text-xs sm:text-[13px] tracking-wide text-slate-700 mb-1.5 flex items-center justify-between gap-2"
        >
          <span>
            {label}
            {required ? (
              <span className="text-red-500 ms-1" aria-hidden="true">*</span>
            ) : optionalLabel && !/\(optional\)|\(اختياري\)/i.test(label) ? (
              <span className="ms-1.5 font-body font-normal text-[11px] text-slate-400">
                {optionalLabel}
              </span>
            ) : null}
          </span>
        </label>
      )}

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        name={name}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={handleInputChange}
        className="sr-only"
        aria-required={required || undefined}
      />

      {/* Dropzone — full height when empty, collapses to compact ~72px strip once files exist */}
      <button
        type="button"
        onClick={handleTriggerBrowse}
        onDragEnter={handleDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        disabled={isDropzoneDisabled}
        aria-label={label || t('fileValidation.dropOrBrowse', 'Drag files here or click to browse')}
        className={`group w-full rounded-xl border-2 border-dashed transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
          hasFiles
            ? 'min-h-[68px] px-4 py-3 flex items-center justify-center gap-3 text-start'
            : 'min-h-[132px] p-4 sm:p-5 flex flex-col items-center justify-center text-center'
        } ${
          isAtLimit
            ? 'border-slate-200 bg-slate-100/80 text-slate-400 cursor-not-allowed'
            : isDragging
              ? 'border-primary bg-primary/10 ring-2 ring-primary/20'
              : hasError
                ? 'border-red-300 bg-red-50/30 hover:border-red-400 cursor-pointer'
                : 'border-slate-200 bg-slate-50/60 hover:border-primary hover:bg-primary/5 cursor-pointer'
        }`}
      >
        {isAtLimit ? (
          <div className="flex items-center gap-2 text-center">
            <Icon icon="block" className="text-base text-slate-400 shrink-0" />
            <span className="text-xs font-medium text-slate-500">
              {t('fileValidation.limitReached', 'Limit reached, remove a file to add more')}
            </span>
          </div>
        ) : isDragging ? (
          <div className="flex items-center gap-2 text-primary">
            <Icon icon="cloud_upload" className="text-xl" />
            <span className="font-headline text-xs font-bold uppercase tracking-wider">
              {t('fileValidation.dropToUpload', 'Drop to upload')}
            </span>
          </div>
        ) : hasFiles ? (
          <>
            <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Icon icon={multiple ? 'add' : 'swap_horiz'} className="text-lg" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-headline font-semibold text-deep-blue">
                {multiple
                  ? t('fileValidation.addMoreFiles', '+ Add more files')
                  : t('fileValidation.dropOrClickReplace', 'Drop a new file or click to replace')}
              </p>
              <p className="text-[10px] text-slate-400 font-body truncate">
                {helperText || `${t('fileValidation.maxSize')} · ${t('fileValidation.allowedTypes')}`}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
              <Icon icon={icon} className="text-xl" />
            </div>
            <p className="text-xs font-headline font-semibold text-deep-blue leading-relaxed">
              {description || t('fileValidation.dropOrBrowse', 'Drag files here or click to browse')}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 font-body leading-normal">
              {helperText || `${t('fileValidation.maxSize')} · ${t('fileValidation.allowedTypes')}`}
            </p>
          </>
        )}
      </button>

      {footerHint && !hasFiles && (
        <p className="text-[11px] text-slate-500 mt-1.5 font-body">
          {footerHint}
        </p>
      )}

      <AttachmentPreviewList
        items={previewItems}
        onRemove={handleRemoveFile}
        onReplace={handleTriggerReplace}
        onClearAll={multiple ? handleClearAll : undefined}
        disabled={disabled}
        multiple={multiple}
        maxFiles={maxFiles}
      />

      {error && (
        <div role="alert" className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200 text-xs font-medium self-start">
          <Icon icon="error" className="text-sm shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {validationErrors.length > 0 && (
        <div className="mt-2 space-y-1.5">
          {validationErrors.map((err, i) => (
            <div
              key={i}
              role="alert"
              className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Icon icon="error" className="text-sm shrink-0 text-red-600" />
                <span className="break-words">{err}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {!isAtLimit && (
                  <button
                    type="button"
                    onClick={handleTriggerBrowse}
                    className="rounded-md border border-red-200 bg-white px-2 py-0.5 font-headline text-[10px] font-bold uppercase text-red-700 hover:bg-red-100 transition-colors"
                  >
                    {t('fileValidation.retry', 'Retry')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDismissError(i)}
                  aria-label={t('fileValidation.dismissError', 'Dismiss error')}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-red-500 hover:bg-red-100 transition-colors"
                >
                  <Icon icon="close" className="text-sm leading-none" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
