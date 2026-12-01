import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Icon from '../shared/Icon'

function getDocumentStyle(extension) {
  switch (extension) {
    case 'PDF':
      return {
        icon: 'picture_as_pdf',
        iconBg: 'bg-red-50 text-red-600 border-red-200/80',
        badge: 'bg-red-50 text-red-700 border-red-200',
      }
    case 'XLS':
    case 'XLSX':
    case 'CSV':
      return {
        icon: 'table_chart',
        iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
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

  useEffect(() => {
    setFailedKeys(new Set())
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

  return (
    <div className="mt-3 space-y-2.5">
      {/* Header controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-headline text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {multiple
            ? t('fileValidation.selectedCount', { count: items.length, max: maxFiles })
            : t('fileValidation.selectedFile')}
        </span>

        <div className="flex items-center gap-3">
          {onReplace && (
            <button
              type="button"
              onClick={onReplace}
              disabled={disabled}
              className="inline-flex items-center gap-1 font-headline text-[11px] font-bold uppercase tracking-wider text-primary hover:text-primary-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded disabled:opacity-50"
            >
              <Icon icon="swap_horiz" className="text-sm" />
              <span>{t('fileValidation.replaceFile')}</span>
            </button>
          )}
          {multiple && items.length > 1 && onClearAll && (
            <button
              type="button"
              onClick={onClearAll}
              disabled={disabled}
              className="inline-flex items-center gap-1 font-headline text-[11px] font-bold uppercase tracking-wider text-red-600 hover:text-red-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded disabled:opacity-50"
            >
              <Icon icon="delete_sweep" className="text-sm" />
              <span>{t('fileValidation.clearAll')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Image thumbnail previews */}
      {imageItems.length > 0 && (
        <div className={multiple ? 'grid grid-cols-2 sm:grid-cols-3 gap-2.5' : 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'}>
          {imageItems.map((item) => {
            const isBroken = failedKeys.has(item.key) || !item.previewUrl
            return (
              <div
                key={item.key}
                className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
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

                <button
                  type="button"
                  onClick={() => onRemove?.(item.index)}
                  disabled={disabled}
                  aria-label={t('fileValidation.removeFile', { name: item.file.name })}
                  title={t('fileValidation.removeFile', { name: item.file.name })}
                  className="absolute end-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/75 text-white transition-colors hover:bg-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50"
                >
                  <Icon icon="close" className="text-sm leading-none" />
                </button>

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-slate-800" title={item.file.name}>
                      {item.file.name}
                    </p>
                    <p className="text-[10px] font-mono text-slate-400">
                      {item.sizeLabel}
                    </p>
                  </div>
                  <span className="shrink-0 rounded border border-primary/20 bg-primary/10 px-1.5 py-0.5 font-headline text-[10px] font-bold uppercase text-primary">
                    {item.extension}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Document attachment cards */}
      {docItems.length > 0 && (
        <div className="space-y-2">
          {docItems.map((item) => {
            const style = getDocumentStyle(item.extension)
            return (
              <div
                key={item.key}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-2xs"
              >
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${style.iconBg}`}>
                  <Icon icon={style.icon} className="text-lg" />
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
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onRemove?.(item.index)}
                  disabled={disabled}
                  aria-label={t('fileValidation.removeFile', { name: item.file.name })}
                  title={t('fileValidation.removeFile', { name: item.file.name })}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50"
                >
                  <Icon icon="close" className="text-base leading-none" />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
