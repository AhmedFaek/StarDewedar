import { useTranslation } from 'react-i18next'
import Icon from '../shared/Icon'

export default function FormStepper({ steps = [], onStepClick }) {
  const { t } = useTranslation()
  if (!steps.length) return null

  return (
    <nav aria-label="Form progress" className="mb-7 pb-5 border-b border-slate-100">
      <ol className="grid grid-cols-3 gap-2 sm:gap-4 items-start">
        {steps.map((step, index) => {
          const isCompleted = Boolean(step.completed)
          const isOptional = Boolean(step.optional && !isCompleted)
          const isCurrent = Boolean(step.active && !isCompleted && !isOptional)

          return (
            <li key={step.id || index} className="min-w-0">
              <button
                type="button"
                onClick={() => onStepClick?.(step.id)}
                className="group w-full text-start rounded-lg p-1 -m-1 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <div className="flex items-center gap-2 min-h-[28px]">
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-headline text-[11px] font-bold transition-colors duration-200 ${
                      isCompleted
                        ? 'border-emerald-200 bg-emerald-100 text-emerald-700'
                        : isCurrent
                          ? 'border-primary bg-primary text-white'
                          : isOptional
                            ? 'border-dashed border-slate-300 bg-slate-50 text-slate-400'
                            : 'border-slate-200 bg-slate-50 text-slate-500'
                    }`}
                  >
                    {isCompleted ? (
                      <Icon icon="check" className="text-sm leading-none" />
                    ) : isOptional ? (
                      <Icon icon="remove" className="text-xs leading-none" />
                    ) : (
                      index + 1
                    )}
                  </span>

                  <div className="min-w-0 flex-1 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`truncate font-headline text-[11px] sm:text-xs font-semibold leading-tight group-hover:text-primary transition-colors ${
                        isCompleted
                          ? 'text-emerald-700'
                          : isCurrent
                            ? 'text-deep-blue'
                            : 'text-slate-500'
                      }`}
                    >
                      {step.label}
                    </span>
                    {step.badge ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.25 text-[10px] font-medium text-emerald-700 leading-tight">
                        <Icon icon="check_circle" className="text-[11px] leading-none" />
                        <span className="truncate">{step.badge}</span>
                      </span>
                    ) : isOptional ? (
                      <span className="inline-flex rounded-full bg-slate-100 px-1.5 py-0.25 text-[10px] font-medium text-slate-500 leading-tight">
                        {t('requestPage.optionalWord', 'Optional')}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      isCompleted
                        ? 'w-full bg-emerald-500'
                        : isCurrent
                          ? 'w-1/2 bg-primary'
                          : isOptional
                            ? 'w-full bg-slate-200/70'
                            : 'w-0 bg-slate-200'
                    }`}
                  />
                </div>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
