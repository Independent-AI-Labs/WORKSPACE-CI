import clsx from 'clsx'
import type { ReactNode } from 'react'

export type BadgeVariant = 'default' | 'success' | 'error' | 'warning' | 'info'

export interface BadgeProps {
  children?: ReactNode
  variant?: BadgeVariant
  status?: string
  colorMap?: Record<string, string>
  className?: string
}

const variantStyles: Record<BadgeVariant, string> = {
  default: 'bg-surface-2 text-muted',
  success: 'bg-ok text-bg',
  error: 'bg-error text-bg',
  warning: 'bg-warn text-bg',
  info: 'bg-accent text-bg',
}

const DEFAULT_STATUS_COLORS: Record<string, string> = {
  PENDING: 'bg-surface-2 text-text',
  RUNNING: 'bg-accent text-bg',
  COMPLETED: 'bg-ok text-bg',
  FAILED: 'bg-error text-bg',
  CANCELLED: 'bg-surface-2 text-muted',
  pending: 'bg-surface-2 text-text',
  running: 'bg-accent text-bg',
  completed: 'bg-ok text-bg',
  failed: 'bg-error text-bg',
  cancelled: 'bg-surface-2 text-muted',
  active: 'bg-ok text-bg',
  inactive: 'bg-surface-2 text-muted',
  success: 'bg-ok text-bg',
  error: 'bg-error text-bg',
  warning: 'bg-warn text-bg',
}

export function Badge({ children, variant = 'default', status, colorMap, className }: BadgeProps) {
  const colorClass = status
    ? (colorMap ?? DEFAULT_STATUS_COLORS)[status] || 'bg-surface-2 text-muted'
    : variantStyles[variant]

  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-medium',
        colorClass,
        className,
      )}
    >
      {status || children}
    </span>
  )
}
