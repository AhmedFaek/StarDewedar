import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Icon from '../shared/Icon'

export default function SearchableSelect({
  label,
  name,
  value = '',
  onChange,
  onBlur,
  options = [],
  placeholder = 'Select an option',
  searchPlaceholder,
  noResultsText,
  required = false,
  optionalLabel = '',
  error = '',
  success = false,
  helperText = '',
  disabled = false,
  id,
  className = '',
}) {
  const { t } = useTranslation()
  const generatedId = useId()
  const inputId = id || name || generatedId
  const listboxId = `${inputId}-listbox`
  const containerRef = useRef(null)
  const searchInputRef = useRef(null)

  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlightedIndex, setHighlightedIndex] = useState(0)

  const selectedOption = useMemo(
    () => options.find((opt) => String(opt.value) === String(value)) || null,
    [options, value]
  )

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((opt) =>
      String(opt.label || '').toLowerCase().includes(q)
    )
  }, [options, query])

  useEffect(() => {
    setHighlightedIndex(0)
  }, [query, isOpen])

  useEffect(() => {
    if (!isOpen) return undefined
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false)
        setQuery('')
        onBlur?.()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen, onBlur])

  useEffect(() => {
    if (isOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 0)
    }
  }, [isOpen])

  const selectOption = (opt) => {
    onChange?.({ target: { name, value: opt.value } })
    setIsOpen(false)
    setQuery('')
    onBlur?.()
  }

  const handleKeyDown = (event) => {
    if (!isOpen) {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
        event.preventDefault()
        if (!disabled) setIsOpen(true)
      }
      return
    }

    if (event.key === 'Escape') {
      event.preventDefault()
      setIsOpen(false)
      setQuery('')
      onBlur?.()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlightedIndex((prev) => (prev + 1) % Math.max(1, filteredOptions.length))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlightedIndex((prev) =>
        (prev - 1 + Math.max(1, filteredOptions.length)) % Math.max(1, filteredOptions.length)
      )
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (filteredOptions[highlightedIndex]) {
        selectOption(filteredOptions[highlightedIndex])
      }
    }
  }

  const showSuccess = Boolean(success && !error && selectedOption)

  return (
    <div ref={containerRef} className={`flex flex-col relative ${className}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="font-headline font-semibold text-xs sm:text-[13px] tracking-wide text-slate-700 mb-1.5 flex items-center justify-between"
        >
          <span>
            {label}
            {required ? (
              <span className="text-red-500 ms-1" aria-hidden="true">*</span>
            ) : optionalLabel ? (
              <span className="ms-1.5 font-body font-normal text-[11px] text-slate-400">
                {optionalLabel}
              </span>
            ) : null}
          </span>
        </label>
      )}

      <button
        id={inputId}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-required={required || undefined}
        aria-invalid={Boolean(error) || undefined}
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`relative flex items-center justify-between w-full min-h-[44px] px-3.5 rounded-xl border text-start transition-all duration-150 outline-none ${
          selectedOption ? 'bg-white text-slate-900' : 'bg-slate-50/70 text-slate-500'
        } ${
          disabled
            ? 'opacity-60 cursor-not-allowed'
            : error
              ? 'border-red-400 hover:border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-200 focus:ring-offset-1'
              : showSuccess
                ? 'border-emerald-300 hover:border-emerald-400 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:ring-offset-1'
                : 'border-slate-200 hover:bg-white hover:border-slate-300 focus:bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 focus:ring-offset-1'
        }`}
      >
        <span className="truncate font-body text-sm pe-2">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {showSuccess && (
            <Icon icon="check_circle" className="text-emerald-600 text-lg leading-none" />
          )}
          <Icon
            icon="expand_more"
            className={`text-slate-400 text-lg transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {isOpen && (
        <div
          className="absolute start-0 end-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
          onKeyDown={handleKeyDown}
        >
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <Icon
                icon="search"
                className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-base"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder || t('requestPage.searchOptions', 'Search options...')}
                className="w-full min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 ps-8 pe-3 py-1.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-primary"
              />
            </div>
          </div>

          <ul
            id={listboxId}
            role="listbox"
            className="max-h-56 overflow-y-auto py-1"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-3.5 py-3 text-xs text-slate-400 text-center">
                {noResultsText || t('requestPage.noOptionsFound', 'No matching options')}
              </li>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = String(opt.value) === String(value)
                const isHighlighted = idx === highlightedIndex
                return (
                  <li
                    key={opt.value}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => selectOption(opt)}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs sm:text-sm cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-primary/10 text-primary font-semibold'
                        : isHighlighted
                          ? 'bg-slate-50 text-slate-900'
                          : 'text-slate-700'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Icon icon="check" className="text-base text-primary shrink-0" />}
                  </li>
                )
              })
            )}
          </ul>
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

