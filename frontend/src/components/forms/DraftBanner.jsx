import { useTranslation } from 'react-i18next'
import Icon from '../shared/Icon'
import { resolveUiLanguage } from '../../utils/language'

export default function DraftBanner({ restoredAt, onDiscard, onDismiss }) {
  const { t, i18n } = useTranslation()
  const lang = resolveUiLanguage(i18n.language)

  if (!restoredAt) return null

  const formattedDate = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(restoredAt))

  return (
    <div
      role="status"
      className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-xs text-slate-700"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon icon="history" className="text-primary text-lg shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="font-medium text-slate-800">
            {t('requestPage.draftRestored', {
              date: formattedDate,
              defaultValue: `We restored your draft from ${formattedDate}.`,
            })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {t(
              'requestPage.draftNoAttachments',
              "Attachments aren't saved in drafts, please re-attach after restoring."
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
        <button
          type="button"
          onClick={onDiscard}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-headline text-[11px] font-semibold text-red-600 hover:bg-red-50 hover:border-red-200 transition-colors"
        >
          {t('requestPage.discardDraft', 'Discard draft')}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('fileValidation.dismissError', 'Dismiss')}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white hover:text-slate-600 transition-colors"
        >
          <Icon icon="close" className="text-base leading-none" />
        </button>
      </div>
    </div>
  )
}

