import { useTranslation } from 'react-i18next'
import TurnstileRecovery from './TurnstileRecovery'
import PrivacyNotice from '../shared/PrivacyNotice'
import Icon from '../shared/Icon'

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
  submitLabel,
  loadingLabel,
  onSaveDraft,
  draftSaved = false,
}) {
  const { t } = useTranslation()

  const statusHint =
    missingCount > 0
      ? t('requestPage.remainingRequired', {
          count: missingCount,
          defaultValue:
            missingCount === 1
              ? '1 required field remaining'
              : `${missingCount} required fields remaining`,
        })
      : !turnstileToken
        ? t('requestPage.completeSecurityCheck', 'Complete the security check above to submit')
        : ''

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

      {/* Primary Submit + Optional Save as draft */}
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
                  : 'bg-primary/55 text-white hover:bg-primary/65 cursor-pointer'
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
              disabled={isSubmitting}
              className="min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 text-xs font-headline font-semibold text-slate-600 hover:text-primary transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 disabled:opacity-50"
            >
              <Icon icon={draftSaved ? 'check' : 'bookmark_border'} className="text-base" />
              <span>
                {draftSaved
                  ? t('requestPage.draftSaved', 'Draft saved')
                  : t('requestPage.saveAsDraft', 'Save as draft')}
              </span>
            </button>
          )}
        </div>

        {/* Live missing-fields explanation */}
        {statusHint && !isSubmitting && (
          <p className="text-xs text-slate-500 font-body flex items-center gap-1.5">
            <Icon icon="info" className="text-sm text-slate-400" />
            <span>{statusHint}</span>
          </p>
        )}

        {/* Privacy note directly below button, aligned start */}
        <div className="pt-1 text-start">
          <PrivacyNotice className="!text-start" />
        </div>
      </div>
    </div>
  )
}

