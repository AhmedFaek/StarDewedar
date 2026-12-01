import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Icon from '../shared/Icon'

function getFileTypeStyle(extension) {
  switch (extension) {
    case 'PDF':
      return {
        icon: 'picture_as_pdf',
        iconBg: 'bg-red-50 text-red-600 border-red-200/80',
        badge: 'bg-red-50 text-red-700 border-red-200',
      }
    case 'XLS':
    case 'XLSX':
      return {
        icon: 'table_chart',
        iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      }
    case 'CSV':
      return {
        icon: 'dataset',
        iconBg: 'bg-teal-50 text-teal-700 border-teal-200/80',
        badge: 'bg-teal-50 text-teal-700 border-teal-200',
      }
    case 'JPG':
    case 'JPEG':
    case 'PNG':
      return {
        icon: 'image',
        iconBg: 'bg-purple-50 text-purple-700 border-purple-200/80',
        badge: 'bg-purple-50 text-purple-700 border-purple-200',
      }
    default:
      return {
        icon: 'description',
        iconBg: 'bg-slate-100 text-slate-600 border-slate-200',
        badge: 'bg-slate-100 text-slate-700 border-slate-200',
      }
  }
}

export default function AttachmentPreviewList({
  items = [],
  onRemove,
  onReplace,
  onClearAll,
  disabled = false,
  multiple = false,
  maxFiles = 1,
}) {
  const { t } = useTranslation()
  const [failedKeys, setFailedKeys] = useState(() => new Set())
  const [confirmClear, setConfirmClear] = useState(false)

  useEffect(() => {
    setFailedKeys(new Set())
    if (items.length <= 1) {
      setConfirmClear(false)
    }
  }, [items])

  if (!items.length) return null

  const imageItems = items.map((item, index) => ({ ...item, index })).filter((item) => item.isImage)
  const docItems = items.map((item, index) => ({ ...item, index })).filter((item) => !item.isImage)

  const markFailed = (key) => {
    setFailedKeys((prev) => {
      const next = new Set(prev)
      next.add(key)
      return next
    })
  }

  const isAtLimit = multiple && items.length >= maxFiles
  const isNearLimit = multiple && items.length === maxFiles - 1

  return (
    <div className="mt-3 space-y-2.5">
      {/* Header controls (multi-file counter pill + Clear all with confirmation) */}
      {multiple && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-headline text-[11px] font-bold tracking-wide transition-colors ${
              isAtLimit
                ? 'border-red-200 bg-red-50 text-red-700'
                : isNearLimit
                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            <span>{items.length} / {maxFiles}</span>
          </span>

          {items.length > 1 && onClearAll && (
            confirmClear ? (
              <div className="inline-flex items-center gap-2">
                <span className="text-[11px] text-slate-600 font-medium">
                  {t('fileValidation.confirmClearAll', 'Clear all files?')}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false)
                    onClearAll()
                  }}
                  disabled={disabled}
                  className="rounded-md bg-red-600 px-2 py-0.5 font-headline text-[10px] font-bold uppercase text-white hover:bg-red-700 transition-colors"
                >
                  {t('fileValidation.confirmYes', 'Yes')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-headline text-[10px] font-bold uppercase text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  {t('fileValidation.confirmNo', 'Cancel')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                disabled={disabled}
                className="inline-flex items-center gap-1 font-headline text-[11px] font-semibold text-red-600 hover:text-red-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded disabled:opacity-50"
              >
                <Icon icon="delete_sweep" className="text-sm" />
                <span>{t('fileValidation.clearAll')}</span>
              </button>
            )
          )}
        </div>
      )}

      {/* Image thumbnail previews */}
      {imageItems.length > 0 && (
        <div className={multiple ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' : 'grid grid-cols-1 gap-2.5'}>
          {imageItems.map((item) => {
            const isBroken = failedKeys.has(item.key) || !item.previewUrl
            const style = getFileTypeStyle(item.extension)
            return (
              <div
                key={item.key}
                className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs transition-all duration-150"
              >
                <div className="aspect-[16/9] max-h-44 w-full overflow-hidden bg-slate-100">
                  {isBroken ? (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-3 text-center text-slate-400">
                      <Icon icon="broken_image" className="text-2xl" />
                      <span className="text-[11px] font-body">{t('fileValidation.previewUnavailable')}</span>
                    </div>
                  ) : (
                    <img
                      src={item.previewUrl}
                      alt={item.file.name || t('fileValidation.imageAlt')}
                      onError={() => markFailed(item.key)}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>

                {/* Progress bar (ready state) */}
                <div className="h-1 w-full bg-slate-100">
                  <div className="h-full w-full bg-emerald-500 transition-all duration-200" />
                </div>

                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${style.iconBg}`}>
                      <Icon icon={style.icon} className="text-base" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-slate-800" title={item.file.name}>
                        {item.file.name}
                      </p>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className={`inline-flex rounded border px-1.5 py-0.25 font-headline text-[10px] font-bold uppercase ${style.badge}`}>
                          {item.extension}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {item.sizeLabel}
                        </span>
                        <Icon icon="check_circle" className="text-emerald-600 text-xs leading-none" />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!multiple && onReplace && (
                      <button
                        type="button"
                        onClick={onReplace}
                        disabled={disabled}
                        aria-label={t('fileValidation.replaceFile')}
                        title={t('fileValidation.replaceFile')}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                      >
                        <Icon icon="swap_horiz" className="text-base leading-none" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemove?.(item.index)}
                      disabled={disabled}
                      aria-label={t('fileValidation.removeFile', { name: item.file.name })}
                      title={t('fileValidation.removeFile', { name: item.file.name })}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50"
                    >
                      <Icon icon="close" className="text-base leading-none" />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Compact document rows (~48px height) */}
      {docItems.length > 0 && (
        <div className="space-y-2">
          {docItems.map((item) => {
            const style = getFileTypeStyle(item.extension)
            return (
              <div
                key={item.key}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs transition-all duration-150"
              >
                <div className="flex min-h-[48px] items-center gap-2.5 px-3 py-2">
                  <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${style.iconBg}`}>
                    <Icon icon={style.icon} className="text-base" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-slate-800" title={item.file.name}>
                      {item.file.name}
                    </p>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span className={`inline-flex rounded border px-1.5 py-0.25 font-headline text-[10px] font-bold uppercase ${style.badge}`}>
                        {item.extension}
                      </span>
                      {item.sizeLabel && (
                        <span className="text-[10px] font-mono text-slate-400">
                          {item.sizeLabel}
                        </span>
                      )}
                      <Icon icon="check_circle" className="text-emerald-600 text-xs leading-none" />
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!multiple && onReplace && (
                      <button
                        type="button"
                        onClick={onReplace}
                        disabled={disabled}
                        aria-label={t('fileValidation.replaceFile')}
                        title={t('fileValidation.replaceFile')}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                      >
                        <Icon icon="swap_horiz" className="text-base leading-none" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemove?.(item.index)}
                      disabled={disabled}
                      aria-label={t('fileValidation.removeFile', { name: item.file.name })}
                      title={t('fileValidation.removeFile', { name: item.file.name })}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50"
                    >
                      <Icon icon="close" className="text-base leading-none" />
                    </button>
                  </div>
                </div>
                <div className="h-0.5 w-full bg-slate-100">
                  <div className="h-full w-full bg-emerald-500 transition-all duration-200" />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
