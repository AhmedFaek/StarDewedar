import Icon from '../shared/Icon'

export default function FormStepper({ steps = [] }) {
  if (!steps.length) return null

  return (
    <nav aria-label="Form progress" className="mb-7 pb-5 border-b border-slate-100">
      <ol className="grid grid-cols-3 gap-2 sm:gap-4">
        {steps.map((step, index) => {
          const isCompleted = Boolean(step.completed)
          const isCurrent = Boolean(step.active && !isCompleted)
          return (
            <li key={step.id || index} className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-headline text-[11px] font-bold transition-colors duration-200 ${
                    isCompleted
                      ? 'border-emerald-200 bg-emerald-100 text-emerald-700'
                      : isCurrent
                        ? 'border-primary bg-primary text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-500'
                  }`}
                >
                  {isCompleted ? <Icon icon="check" className="text-sm leading-none" /> : index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate font-headline text-[11px] sm:text-xs font-semibold leading-tight ${
                      isCompleted
                        ? 'text-emerald-700'
                        : isCurrent
                          ? 'text-deep-blue'
                          : 'text-slate-500'
                    }`}
                  >
                    {step.label}
                  </p>
                  {step.badge && (
                    <span className="mt-0.5 inline-flex items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.25 text-[10px] font-medium text-emerald-700">
                      <Icon icon="check_circle" className="text-[11px] leading-none" />
                      <span className="truncate">{step.badge}</span>
                    </span>
                  )}
                </div>
              </div>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    isCompleted
                      ? 'w-full bg-emerald-500'
                      : isCurrent
                        ? 'w-1/2 bg-primary'
                        : 'w-0 bg-slate-200'
                  }`}
                />
              </div>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

