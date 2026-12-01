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
      // Backward-compatible fallback for uncontrolled callers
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
    if (disabled) return
    selectionModeRef.current = 'append'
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

  const handleDragOver = (e) => {
    e.preventDefault()
    if (!disabled && !isDragging) {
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
    if (disabled) return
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
          className="font-headline font-bold uppercase text-[11px] sm:text-xs rtl:text-[11px] rtl:font-semibold tracking-wider text-slate-700 mb-1.5 flex items-center justify-between"
        >
          <span>
            {label}
            {required && <span className="text-red-500 ms-1">*</span>}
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

      <button
        type="button"
        onClick={handleTriggerBrowse}
        onDragEnter={handleDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        disabled={disabled}
        aria-label={label || t('fileValidation.dropOrBrowse', 'Drop files here or click to browse')}
        className={`group w-full min-h-[120px] rounded-xl border-2 border-dashed p-4 sm:p-5 flex flex-col items-center justify-center text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
          isDragging
            ? 'border-primary bg-primary/10 ring-2 ring-primary/20'
            : hasError
              ? 'border-red-300 bg-red-50/30 hover:border-red-400'
              : 'border-slate-200 bg-slate-50/60 hover:border-primary hover:bg-primary/5'
        }`}
      >
        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-1.5 sm:mb-2 group-hover:scale-105 transition-transform">
          <Icon icon={icon} className="text-lg sm:text-xl" />
        </div>
        <p className="text-xs rtl:text-[11px] sm:rtl:text-[11.5px] font-headline font-bold rtl:font-medium uppercase tracking-wider text-deep-blue leading-relaxed">
          {description || t('fileValidation.dropOrBrowse', 'Drop files here or click to browse')}
        </p>
        <p className="text-[10px] rtl:text-[9.5px] text-slate-400 mt-0.5 font-body leading-normal">
          {helperText || `${t('fileValidation.maxSize')} · ${t('fileValidation.allowedTypes')}`}
        </p>
      </button>

      {footerHint && (
        <p className="text-[10px] text-slate-400 mt-1 font-body">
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
        <div role="alert" className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-50 text-red-600 border border-red-200 text-xs font-medium self-start">
          <span className="material-symbols-outlined text-sm">error</span>
          <span>{error}</span>
        </div>
      )}

      {validationErrors.map((err, i) => (
        <div key={i} role="alert" className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-50 text-red-600 border border-red-200 text-xs font-medium self-start">
          <span className="material-symbols-outlined text-sm">error</span>
          <span>{err}</span>
        </div>
      ))}
    </div>
  )
}
