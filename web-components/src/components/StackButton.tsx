import clsx from 'clsx'

export interface StackButtonProps {
  onClick: () => void
  active?: boolean
  color?: 'yellow' | 'amber' | 'cyan' | 'pink' | 'emerald' | 'blue' | 'orange'
  disabled?: boolean
  dashed?: boolean
  title?: string
  className?: string
  children: React.ReactNode
}

const ACTIVE_COLORS: Record<string, string> = {
  yellow: 'bg-warn/20 border-warn/50 text-warn',
  amber: 'bg-warn/20 border-warn/50 text-warn',
  cyan: 'bg-teal/20 border-teal/50 text-teal',
  pink: 'bg-error/20 border-error/50 text-error',
  emerald: 'bg-ok/20 border-ok/50 text-ok',
  blue: 'bg-accent/20 border-accent/50 text-accent',
  orange: 'bg-warn/20 border-warn/50 text-warn',
}

export function StackButton({
  onClick,
  active,
  color,
  disabled,
  dashed,
  title,
  className,
  children,
  ...rest
}: StackButtonProps & Record<string, unknown>) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={clsx(
        'flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-xs font-medium transition-colors',
        active && color ? ACTIVE_COLORS[color] : 'bg-panel border-border text-muted hover:border-muted hover:text-text',
        dashed && 'border-dashed',
        disabled && 'cursor-not-allowed opacity-30',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

StackButton.displayName = 'StackButton'
