import { forwardRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Reusable accessible password input with RTL/LTR-aware show/hide toggle.
 * Preserves all standard input props, validation, and password-manager compatibility.
 */
const PasswordInput = forwardRef(function PasswordInput(
  {
    className = '',
    containerClassName = '',
    buttonClassName = '',
    style,
    disabled = false,
    ...props
  },
  ref
) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)

  const toggleLabel = visible
    ? t('auth.hidePassword', 'Hide password')
    : t('auth.showPassword', 'Show password')

  return (
    <div className={`relative ${containerClassName}`}>
      <input
        ref={ref}
        {...props}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={className}
        style={{ paddingInlineEnd: '2.5rem', ...style }}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        disabled={disabled}
        aria-label={toggleLabel}
        aria-pressed={visible}
        title={toggleLabel}
        className={`absolute end-2.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center p-1 text-slate-400 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${buttonClassName}`}
      >
        <span
          className="material-symbols-outlined text-[19px] leading-none"
          aria-hidden="true"
        >
          {visible ? 'visibility_off' : 'visibility'}
        </span>
      </button>
    </div>
  )
})

export default PasswordInput

