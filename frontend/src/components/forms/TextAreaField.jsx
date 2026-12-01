import { useEffect, useRef } from 'react'

export const CHAR_COUNTER_THRESHOLD = 0.8

export default function TextAreaField({
  label,
  placeholder,
  name,
  value = '',
  onChange,
  onBlur,
  rows = 3,
  required = false,
  className = '',
  error = '',
  disabled = false,
  id,
  maxLength,
  showCharCount = false,
  autoGrow = false,
}) {
  const areaId = id || name
  const textareaRef = useRef(null)
  const strValue = String(value ?? '')
  const charCount = strValue.length
  const hasLimit = typeof maxLength === 'number' && maxLength > 0
  const thresholdCount = hasLimit ? Math.floor(maxLength * CHAR_COUNTER_THRESHOLD) : 0
  const shouldShowCounter = Boolean(showCharCount && hasLimit && charCount >= thresholdCount)
  const isNearLimit = hasLimit && charCount >= Math.floor(maxLength * 0.95)

  useEffect(() => {
    if (!autoGrow || !textareaRef.current) return
    const el = textareaRef.current
    el.style.height = 'auto'
    el.style.height = `${Math.max(el.scrollHeight, rows * 24 + 24)}px`
  }, [autoGrow, strValue, rows])

  return (
    <div className="flex flex-col">
      {label && (
        <label
          htmlFor={areaId}
          className="font-headline font-semibold text-xs sm:text-[13px] tracking-wide text-slate-700 mb-1.5 flex items-center justify-between"
        >
          <span>
            {label}
            {required && <span className="text-red-500 ms-1" aria-hidden="true">*</span>}
          </span>
        </label>
      )}
      <textarea
        ref={textareaRef}
        id={areaId}
        name={name}
        value={strValue}
        onChange={onChange}
        onBlur={onBlur}
        placeholder={placeholder}
        rows={rows}
        maxLength={hasLimit ? maxLength : undefined}
        required={required}
        aria-required={required ? 'true' : undefined}
        aria-invalid={error ? 'true' : undefined}
        disabled={disabled}
        className={`w-full p-3 sm:p-3.5 rounded-xl border bg-slate-50/50 hover:bg-white focus:bg-white transition-all font-body text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none resize-none leading-relaxed ${
          error
            ? 'border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100'
            : 'border-slate-200 hover:border-slate-300 focus:border-primary focus:ring-2 focus:ring-primary/10'
        } ${className}`}
      />
      {(error || shouldShowCounter) && (
        <div className="mt-1.5 flex items-start justify-between gap-3">
          {error ? (
            <span className="text-[11px] text-red-500 font-medium flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">error</span>
              {error}
            </span>
          ) : (
            <span />
          )}
          {shouldShowCounter && (
            <span
              dir="ltr"
              data-testid={`${areaId}-char-count`}
              className={`text-[11px] font-mono tabular-nums ms-auto ${
                isNearLimit ? 'text-red-600 font-semibold' : 'text-amber-600 font-semibold'
              }`}
            >
              {charCount.toLocaleString('en-US')} / {maxLength.toLocaleString('en-US')}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
