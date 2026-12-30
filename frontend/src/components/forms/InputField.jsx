import { useTranslation } from 'react-i18next'

export default function InputField({
  label,
  placeholder,
  type = 'text',
  name,
  value,
  onChange,
  onBlur,
  required = false,
  className = '',
  error = '',
  helperText = '',
  success = false,
  prefix = null,
  maxLength,
  variant = 'underline',
  disabled = false,
  id,
  inputMode,
  dir,
}) {
  const { i18n } = useTranslation()
  const inputId = id || name
  const showSuccess = Boolean(success && !error)
  const isRtl = i18n.dir(i18n.resolvedLanguage || i18n.language) === 'rtl'

  return (
    <div className="flex flex-col">
      {label && (
        <label
          htmlFor={inputId}
          className="font-headline font-semibold text-xs sm:text-[13px] tracking-wide text-slate-700 mb-1.5 flex items-center justify-between"
        >
          <span>
            {label}
            {required && <span className="text-red-500 ms-1" aria-hidden="true">*</span>}
          </span>
        </label>
      )}
      {variant === 'bordered' ? (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          className={`relative flex items-center w-full h-10 sm:h-11 rounded-xl border bg-slate-50/50 hover:bg-white focus-within:bg-white transition-all ${
            error
              ? 'border-red-400 focus-within:border-red-500 focus-within:ring-2 focus-within:ring-red-100'
              : 'border-slate-200 hover:border-slate-300 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10'
          }`}
        >
          {prefix && (
            <span className="ps-3 pe-2.5 h-full flex items-center border-e border-slate-200/80 shrink-0 select-none">
              {prefix}
            </span>
          )}
          <div className="relative flex-1 min-w-0 h-full" dir={dir}>
            <input
              id={inputId}
              type={type}
              inputMode={inputMode}
              dir={dir}
              name={name}
              value={value}
              onChange={onChange}
              onBlur={onBlur}
              maxLength={maxLength}
              placeholder={placeholder}
              required={required}
              aria-required={required ? 'true' : undefined}
              aria-invalid={error ? 'true' : undefined}
              disabled={disabled}
              className={`w-full h-full bg-transparent px-3.5 ${
                showSuccess ? (isRtl ? 'pl-9' : 'pr-9') : ''
              } font-body text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none ${className}`}
            />
          </div>
          {showSuccess && (
            <span
              className={`material-symbols-outlined text-[18px] text-emerald-500 absolute ${
                isRtl ? 'left-3' : 'right-3'
              } pointer-events-none select-none`}
              aria-hidden="true"
              data-testid={`${inputId}-valid-check`}
            >
              check_circle
            </span>
          )}
        </div>
      ) : (
        <input
          id={inputId}
          type={type}
          inputMode={inputMode}
          dir={dir}
          name={name}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          maxLength={maxLength}
          placeholder={placeholder}
          required={required}
          aria-required={required ? 'true' : undefined}
          aria-invalid={error ? 'true' : undefined}
          disabled={disabled}
          className={`border-0 border-b-2 bg-surface-container-low px-3 sm:px-4 py-2 sm:py-3 focus:ring-0 transition-colors font-body text-sm rtl:text-base placeholder:text-slate-400 ${
            error
              ? 'border-red-500 focus:border-red-500'
              : 'border-surface-variant focus:border-tertiary'
          } ${className}`}
        />
      )}
      {error ? (
        <span className="mt-1 text-[11px] text-red-500 font-medium flex items-center gap-1">
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">error</span>
          {error}
        </span>
      ) : helperText ? (
        <span className="mt-1 text-[11px] text-slate-500 font-body">
          {helperText}
        </span>
      ) : null}
    </div>
  )
}
