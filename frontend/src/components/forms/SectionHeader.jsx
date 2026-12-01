import Icon from '../shared/Icon'

export default function SectionHeader({ number, title, completed = false }) {
  return (
    <div className="flex items-center gap-3 mb-5 pb-2.5 border-b border-slate-100">
      <span
        aria-hidden="true"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-headline text-xs font-bold transition-colors duration-200 ${
          completed
            ? 'border-emerald-200 bg-emerald-100 text-emerald-700'
            : 'border-primary/20 bg-primary/10 text-primary'
        }`}
      >
        {completed ? <Icon icon="check" className="text-base leading-none" /> : number}
      </span>
      <h3 className="font-headline text-base sm:text-lg font-bold tracking-tight text-deep-blue">
        {title}
      </h3>
    </div>
  )
}

