import { forwardRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Reusable accessible password input with RTL/LTR-aware show/hide toggle for the admin dashboard.
 * Preserves all standard input props, validation, and password-manager compatibility.
 */
export const PasswordInput = forwardRef(function PasswordInput(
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
    ? t('login.hide_password', 'Hide password')
    : t('login.show_password', 'Show password')

  return (
    <div className={`relative ${containerClassName}`}>
      <input
        ref={ref}
        {...props}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={className}
        style={{ paddingInlineEnd: '2.75rem', ...style }}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        disabled={disabled}
        aria-label={toggleLabel}
        aria-pressed={visible}
        title={toggleLabel}
        className={`absolute end-3 top-1/2 -translate-y-1/2 inline-flex items-center justify-center p-1 text-secondary hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${buttonClassName}`}
      >
        <span
          className="material-symbols-outlined text-lg leading-none"
          aria-hidden="true"
        >
          {visible ? 'visibility_off' : 'visibility'}
        </span>
      </button>
    </div>
  )
})

export default PasswordInput

