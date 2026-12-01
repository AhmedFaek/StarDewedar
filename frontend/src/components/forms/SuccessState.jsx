import { useTranslation } from 'react-i18next'
import Icon from '../shared/Icon'

export default function SuccessState({
  referenceId,
  title,
  responseTime,
  summaryItems = [],
  nextSteps = [],
  onReset,
}) {
  const { t } = useTranslation()

  return (
    <div className="py-4 sm:py-6 space-y-6 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-start gap-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
          <Icon icon="check_circle" className="text-2xl" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-headline text-lg sm:text-xl font-bold text-deep-blue">
            {title || t('requestPage.successTitle', 'Request Submitted Successfully')}
          </h3>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 font-body leading-relaxed">
            {responseTime}
          </p>
          {referenceId && (
            <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-1.5">
              <span className="font-headline text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t('requestPage.referenceNumber', 'Reference')}
              </span>
              <span className="font-mono text-xs font-bold text-deep-blue" dir="ltr">
                #{String(referenceId).slice(0, 8).toUpperCase()}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Submission summary */}
      {summaryItems.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
          <h4 className="font-headline text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
            {t('requestPage.submittedSummary', 'Submission Summary')}
          </h4>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {summaryItems.map((item, idx) => (
              <div key={idx} className="min-w-0">
                <dt className="text-[11px] font-headline font-semibold text-slate-500">
                  {item.label}
                </dt>
                <dd className="mt-0.5 truncate text-xs sm:text-sm font-medium text-slate-900" title={item.value}>
                  {item.value || '—'}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {/* Next steps */}
      {nextSteps.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <h4 className="font-headline text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
            {t('requestPage.nextSteps.title', 'What happens next')}
          </h4>
          <ol className="space-y-2.5">
            {nextSteps.map((step, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 font-headline text-[10px] font-bold text-primary mt-0.5">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div>
        <button
          type="button"
          onClick={onReset}
          className="h-11 px-6 rounded-xl border border-primary bg-white text-primary hover:bg-primary hover:text-white font-headline font-bold uppercase tracking-wider text-xs transition-colors inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Icon icon="add_circle" className="text-base" />
          <span>{t('requestPage.submitAnother', 'Submit another request')}</span>
        </button>
      </div>
    </div>
  )
}

