import { useTranslation } from 'react-i18next'
import TurnstileRecovery from './TurnstileRecovery'
import PrivacyNotice from '../shared/PrivacyNotice'
import Icon from '../shared/Icon'
import { resolveUiLanguage } from '../../utils/language'

export default function SubmitBar({
  turnstileRef,
  visible,
  turnstileToken,
  onTurnstileVerify,
  onTurnstileExpire,
  onTurnstileError,
  isSubmitting,
  isReady,
  missingCount = 0,
  onFocusFirstMissing,
  submitLabel,
  loadingLabel,
  onSaveDraft,
  canSaveDraft = false,
  draftSavedAt = null,
  draftStorageError = '',
}) {
  const { t, i18n } = useTranslation()
  const lang = resolveUiLanguage(i18n.language)

  const formattedDraftTime = draftSavedAt
    ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(draftSavedAt))
    : ''

  const missingLabel =
    missingCount === 1
      ? t('requestPage.remainingRequiredOne', '1 required field remaining')
      : t('requestPage.remainingRequiredMany', {
          count: missingCount,
          defaultValue: `${missingCount} required fields remaining`,
        })

  return (
    <div className="pt-4 border-t border-slate-100 space-y-5">
      {/* Cloudflare Turnstile directly above submit button, aligned inline-start */}
      <div className="space-y-1.5 text-start">
        <p className="font-headline font-semibold text-xs tracking-wide text-slate-600">
          {t('turnstile.verifyPrompt')}
        </p>
        <TurnstileRecovery
          ref={turnstileRef}
          visible={visible}
          onVerify={onTurnstileVerify}
          onExpire={onTurnstileExpire}
          onError={onTurnstileError}
        />
      </div>

      {/* Primary Submit + Save as draft */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
          <button
            type="submit"
            disabled={isSubmitting}
            aria-disabled={isSubmitting || !isReady}
            aria-busy={isSubmitting || undefined}
            className={`w-full sm:w-auto sm:min-w-[210px] h-12 px-7 rounded-xl font-headline font-bold uppercase tracking-wider text-xs sm:text-sm shadow-sm transition-all duration-150 flex items-center justify-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
              isSubmitting
                ? 'bg-primary text-white opacity-80 cursor-wait'
                : isReady
                  ? 'bg-primary hover:bg-primary-dark text-white hover:shadow-md active:scale-[0.99] cursor-pointer'
                  : 'bg-primary/50 text-white hover:bg-primary/60 cursor-pointer'
            }`}
          >
            {isSubmitting ? (
              <>
                <span className="submit-spinner" aria-hidden="true" />
                <span>{loadingLabel}</span>
              </>
            ) : (
              <>
                <span>{submitLabel}</span>
                <Icon
                  icon="arrow_forward"
                  className="text-base transition-transform rtl:rotate-180 group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
                />
              </>
            )}
          </button>

          {onSaveDraft && (
            <button
              type="button"
              onClick={onSaveDraft}
              disabled={isSubmitting || !canSaveDraft}
              className="min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 text-xs font-headline font-semibold text-slate-600 hover:text-primary transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Icon icon={formattedDraftTime && !canSaveDraft ? 'check' : 'bookmark_border'} className="text-base" />
              <span>{t('requestPage.saveAsDraft', 'Save as draft')}</span>
            </button>
          )}
        </div>

        {/* Live missing-fields link + Draft saved status */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-body">
          {!isSubmitting && missingCount > 0 && (
            <button
              type="button"
              onClick={onFocusFirstMissing}
              className="inline-flex items-center gap-1 text-slate-600 hover:text-primary underline decoration-slate-300 underline-offset-2 transition-colors"
            >
              <Icon icon="info" className="text-sm text-slate-400" />
              <span>{missingLabel}</span>
            </button>
          )}

          {!isSubmitting && missingCount === 0 && !turnstileToken && (
            <span className="inline-flex items-center gap-1 text-slate-500">
              <Icon icon="shield" className="text-sm text-slate-400" />
              <span>{t('requestPage.completeSecurityCheck', 'Complete the security check above to submit')}</span>
            </span>
          )}

          {formattedDraftTime && !draftStorageError && (
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <Icon icon="cloud_done" className="text-sm" />
              <span>
                {t('requestPage.draftSavedAt', {
                  time: formattedDraftTime,
                  defaultValue: `Draft saved at ${formattedDraftTime}`,
                })}
              </span>
            </span>
          )}

          {draftStorageError && (
            <span role="alert" className="inline-flex items-center gap-1 text-amber-700">
              <Icon icon="warning" className="text-sm" />
              <span>
                {t('requestPage.draftStorageFailed', 'Could not save draft in browser storage.')}
              </span>
            </span>
          )}
        </div>

        {/* Privacy note directly below button, aligned start */}
        <div className="pt-1 text-start">
          <PrivacyNotice className="!text-start" />
        </div>
      </div>
    </div>
  )
}
