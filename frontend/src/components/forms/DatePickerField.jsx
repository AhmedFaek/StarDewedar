import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Icon from '../shared/Icon'
import { resolveUiLanguage } from '../../utils/language'

// Configurable blocked weekend days (0 = Sunday ... 5 = Friday, 6 = Saturday).
// Egypt standard weekend: Friday (5) blocked by default.
export const BLOCKED_WEEKEND_DAYS = [5]

function toIsoDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseIsoDate(str) {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null
  const [y, m, d] = str.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function getNextAvailableDate(blockedDays = BLOCKED_WEEKEND_DAYS) {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  for (let i = 0; i < 14; i += 1) {
    if (!blockedDays.includes(d.getDay())) {
      return toIsoDate(d)
    }
    d.setDate(d.getDate() + 1)
  }
  return toIsoDate(new Date())
}

export default function DatePickerField({
  label,
  name,
  value = '',
  onChange,
  onBlur,
  required = false,
  error = '',
  helperText = '',
  disabled = false,
  blockedDays = BLOCKED_WEEKEND_DAYS,
  id,
  className = '',
}) {
  const { t, i18n } = useTranslation()
  const lang = resolveUiLanguage(i18n.language)
  const locale = lang === 'ar' ? 'ar-EG' : 'en-GB'
  const generatedId = useId()
  const inputId = id || name || generatedId
  const containerRef = useRef(null)

  const today = useMemo(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }, [])

  const selectedDate = useMemo(() => parseIsoDate(value), [value])
  const [isOpen, setIsOpen] = useState(false)
  const [viewMonth, setViewMonth] = useState(() => {
    const base = selectedDate || today
    return new Date(base.getFullYear(), base.getMonth(), 1)
  })

  useEffect(() => {
    if (!isOpen) return undefined
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false)
        onBlur?.()
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [isOpen, onBlur])

  const formattedDisplay = useMemo(() => {
    if (!selectedDate) return ''
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(selectedDate)
  }, [selectedDate, locale])

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        month: 'long',
        year: 'numeric',
      }).format(viewMonth),
    [viewMonth, locale]
  )

  const weekdayLabels = useMemo(() => {
    const base = new Date(2026, 0, 4) // Sunday
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base)
      d.setDate(base.getDate() + i)
      return new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(d)
    })
  }, [locale])

  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear()
    const month = viewMonth.getMonth()
    const firstDayOfWeek = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const cells = []

    for (let i = 0; i < firstDayOfWeek; i += 1) {
      cells.push(null)
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateObj = new Date(year, month, day)
      const iso = toIsoDate(dateObj)
      const isPast = dateObj < today
      const isWeekend = blockedDays.includes(dateObj.getDay())
      cells.push({
        day,
        iso,
        disabled: isPast || isWeekend,
        isWeekend,
        isSelected: iso === value,
        isToday: iso === toIsoDate(today),
      })
    }
    return cells
  }, [viewMonth, today, blockedDays, value])

  const handleSelectDate = (cell) => {
    if (!cell || cell.disabled) return
    onChange?.({ target: { name, value: cell.iso } })
    setIsOpen(false)
    onBlur?.()
  }

  return (
    <div ref={containerRef} className={`flex flex-col relative ${className}`}>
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

      <button
        id={inputId}
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-required={required || undefined}
        aria-invalid={Boolean(error) || undefined}
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`flex items-center justify-between w-full min-h-[44px] px-3.5 rounded-xl border text-start transition-all duration-150 outline-none ${
          formattedDisplay ? 'bg-white text-slate-900 border-slate-300' : 'bg-slate-50/70 text-slate-500 border-slate-200'
        } ${
          disabled
            ? 'opacity-60 cursor-not-allowed'
            : error
              ? 'border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-200 focus:ring-offset-1'
              : 'hover:bg-white hover:border-slate-300 focus:bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 focus:ring-offset-1'
        }`}
      >
        <span className="truncate font-body text-sm">
          {formattedDisplay || t('requestVisit.selectDate', 'Select inspection date')}
        </span>
        <Icon icon="calendar_month" className="text-slate-500 text-lg shrink-0 ms-2" />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={label}
          className="absolute start-0 top-full z-30 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
              aria-label={t('requestVisit.prevMonth', 'Previous month')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <Icon icon="chevron_left" className="text-lg rtl:rotate-180" />
            </button>
            <span className="font-headline text-xs font-bold text-deep-blue">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() => setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
              aria-label={t('requestVisit.nextMonth', 'Next month')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <Icon icon="chevron_right" className="text-lg rtl:rotate-180" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center mb-1">
            {weekdayLabels.map((wd, idx) => (
              <span key={idx} className="text-[10px] font-headline font-semibold text-slate-400 py-1">
                {wd}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((cell, idx) =>
              !cell ? (
                <span key={`empty-${idx}`} />
              ) : (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={cell.disabled}
                  onClick={() => handleSelectDate(cell)}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-body transition-colors ${
                    cell.isSelected
                      ? 'bg-primary text-white font-bold shadow-2xs'
                      : cell.disabled
                        ? 'text-slate-300 cursor-not-allowed line-through'
                        : cell.isToday
                          ? 'border border-primary/40 bg-primary/5 text-primary font-semibold hover:bg-primary/15'
                          : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {cell.day}
                </button>
              )
            )}
          </div>

          {blockedDays.includes(5) && (
            <p className="mt-2.5 border-t border-slate-100 pt-2 text-[10px] text-slate-400">
              {t('requestVisit.fridaysUnavailable', 'Fridays and past dates are unavailable.')}
            </p>
          )}
        </div>
      )}

      {error ? (
        <span
          role="alert"
          className="mt-1.5 inline-flex items-center gap-1 text-xs text-red-600 font-medium"
        >
          <Icon icon="error" className="text-sm leading-none" />
          <span>{error}</span>
        </span>
      ) : helperText ? (
        <span className="mt-1 text-[11px] text-slate-500 font-body">{helperText}</span>
      ) : null}
    </div>
  )
}

