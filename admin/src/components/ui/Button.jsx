export const Button = ({ 
  children, 
  variant = 'primary',
  size = 'md',
  className = '',
  icon,
  ...props 
}) => {
  const baseClasses = "font-headline font-semibold uppercase tracking-wider transition-smooth inline-flex items-center gap-2 justify-center text-center"
  
  const sizeClasses = {
    sm: 'px-3 py-1.5 text-[11px]',
    md: 'px-4 py-2 text-xs',
    lg: 'px-6 py-3 text-[13px]',
  }

  const variantClasses = {
    primary: 'bg-primary text-white hover:bg-[#15639E] shadow-xs',
    secondary: 'bg-secondary text-on-secondary hover:bg-on-surface-variant',
    tertiary: 'bg-primary text-white hover:bg-[#15639E] shadow-xs',
    outline: 'border border-primary text-primary hover:bg-surface-container-low',
    ghost: 'text-primary hover:bg-surface-container-low',
  }

  return (
    <button
      className={`${baseClasses} ${sizeClasses[size]} ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {icon && <span className="material-symbols-outlined text-sm">{icon}</span>}
      {children}
    </button>
  )
}
