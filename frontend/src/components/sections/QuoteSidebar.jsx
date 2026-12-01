import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import Icon from '../shared/Icon'

export default function QuoteSidebar({ variant = 'quote' }) {
  const { t } = useTranslation()
  const translationKey =
    variant === 'boq'
      ? 'requestBOQ'
      : variant === 'visit'
      ? 'requestVisit'
      : 'requestQuote'

  const iconName =
    variant === 'boq'
      ? 'description'
      : variant === 'visit'
      ? 'engineering'
      : 'request_quote'

  const benefits = [
    {
      icon: variant === 'boq' ? 'receipt_long' : variant === 'visit' ? 'speed' : 'schedule',
      text: t(`${translationKey}.benefit1`),
    },
    {
      icon: 'verified',
      text: t(`${translationKey}.benefit2`),
    },
    {
      icon: 'support_agent',
      text: t(`${translationKey}.benefit3`),
    },
  ]

  const nextStepsByVariant = {
    quote: [
      {
        step: '01',
        title: t('requestPage.nextSteps.quoteStep1Title', 'Submission received'),
        desc: t('requestPage.nextSteps.quoteStep1Desc', 'Instant confirmation & reference ID'),
      },
      {
        step: '02',
        title: t('requestPage.nextSteps.quoteStep2Title', 'Engineering review (within 24 hours)'),
        desc: t('requestPage.nextSteps.quoteStep2Desc', 'Technical specs & pricing evaluated'),
      },
      {
        step: '03',
        title: t('requestPage.nextSteps.quoteStep3Title', 'Quote delivered'),
        desc: t('requestPage.nextSteps.quoteStep3Desc', 'Detailed proposal sent to your email'),
      },
    ],
    boq: [
      {
        step: '01',
        title: t('requestPage.nextSteps.boqStep1Title', 'Submission received'),
        desc: t('requestPage.nextSteps.boqStep1Desc', 'Instant confirmation & reference ID'),
      },
      {
        step: '02',
        title: t('requestPage.nextSteps.boqStep2Title', 'BOQ review (24–48h)'),
        desc: t('requestPage.nextSteps.boqStep2Desc', 'Quantities & technical specs verified'),
      },
      {
        step: '03',
        title: t('requestPage.nextSteps.boqStep3Title', 'Itemized quote delivered'),
        desc: t('requestPage.nextSteps.boqStep3Desc', 'Line-by-line pricing sent to your email'),
      },
    ],
    visit: [
      {
        step: '01',
        title: t('requestPage.nextSteps.visitStep1Title', 'Request received'),
        desc: t('requestPage.nextSteps.visitStep1Desc', 'Instant confirmation & reference ID'),
      },
      {
        step: '02',
        title: t('requestPage.nextSteps.visitStep2Title', 'Visit confirmed by phone (within 24h)'),
        desc: t('requestPage.nextSteps.visitStep2Desc', 'Engineer coordinates arrival window'),
      },
      {
        step: '03',
        title: t('requestPage.nextSteps.visitStep3Title', 'On-site assessment and report'),
        desc: t('requestPage.nextSteps.visitStep3Desc', 'Inspection and engineering recommendations'),
      },
    ],
  }

  const nextSteps = nextStepsByVariant[variant] || nextStepsByVariant.quote

  return (
    <aside className="lg:col-span-4 flex flex-col justify-between bg-gradient-to-b from-[#0B1F3A] via-[#0D2338] to-[#0A1A2B] text-white p-5 sm:p-6 lg:p-8 relative overflow-hidden rounded-t-2xl lg:rounded-t-none lg:rounded-s-2xl lg:sticky lg:top-24 lg:self-start lg:min-h-[620px]">
      {/* Decorative architectural ambient glow */}
      <div className="absolute top-0 end-0 -me-16 -mt-16 w-56 h-56 rounded-full bg-primary/15 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 start-0 -ms-16 -mb-16 w-48 h-48 rounded-full bg-sky-400/10 blur-2xl pointer-events-none" />

      <div className="relative z-10">
        {/* SDC Badge */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] sm:text-[11px] font-headline font-bold uppercase tracking-wider text-sky-300">
          <Icon icon={iconName} className="text-sm" />
          <span>{t(`${translationKey}.sidebarBadge`)}</span>
        </div>

        {/* Unified sentence-case headline with accent blue phrase */}
        <h2 className="text-lg sm:text-xl lg:text-2xl font-headline font-bold tracking-tight text-white mt-3 lg:mt-4 leading-snug">
          {t(`${translationKey}.sidebarTitle1`)}{' '}
          <span className="text-primary-light inline">
            {t(`${translationKey}.sidebarTitle2`)}
          </span>
        </h2>

        {/* Description */}
        <p className="mt-2 lg:mt-3 text-xs sm:text-sm text-slate-300 leading-relaxed font-body">
          {t(`${translationKey}.sidebarDesc`)}
        </p>

        {/* Benefits — collapsed to single compact strip on <lg, vertical list on lg+ */}
        <div className="mt-4 lg:mt-6 flex flex-wrap gap-x-4 gap-y-2 lg:flex-col lg:gap-3 pt-4 border-t border-white/10">
          {benefits.map((b, idx) => (
            <div key={idx} className="flex items-center gap-2 lg:gap-3">
              <div className="w-6 h-6 lg:w-7 lg:h-7 rounded-lg bg-primary/20 text-sky-300 flex items-center justify-center shrink-0 border border-primary/30">
                <Icon icon={b.icon} className="text-xs lg:text-sm" />
              </div>
              <span className="text-[11px] lg:text-xs text-slate-200 font-medium leading-snug">
                {b.text}
              </span>
            </div>
          ))}
        </div>

        {/* What happens next — vertical stepper (desktop lg+) */}
        <div className="hidden lg:block mt-6 pt-5 border-t border-white/10">
          <p className="text-[11px] font-headline font-semibold uppercase tracking-wider text-sky-300 mb-3.5">
            {t('requestPage.nextSteps.title', 'What happens next')}
          </p>
          <ol className="relative space-y-4">
            {nextSteps.map((item, idx) => (
              <li key={item.step} className="relative flex items-start gap-3">
                {idx < nextSteps.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute start-[11px] top-6 h-[calc(100%+4px)] w-px bg-white/15"
                  />
                )}
                <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-sky-400/40 bg-primary/25 font-headline text-[10px] font-bold text-sky-200">
                  {idx + 1}
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className="text-xs font-semibold text-white leading-snug">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-snug font-body">
                    {item.desc}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* Quick Help Footer — pinned at bottom */}
      <div className="relative z-10 pt-4 mt-5 lg:pt-5 lg:mt-8 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 lg:block">
        <p className="text-[11px] font-headline uppercase tracking-wider text-slate-400 font-semibold lg:mb-1">
          {t('requestPage.needAssistance', 'Need immediate assistance?')}
        </p>
        <Link
          to="/contact"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300 hover:text-white transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 rounded"
        >
          <span>{t('requestPage.contactOurTeam', 'Contact our engineering desk')}</span>
          <Icon
            icon="arrow_forward"
            className="text-sm transition-transform rtl:rotate-180 group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
          />
        </Link>
      </div>
    </aside>
  )
}
