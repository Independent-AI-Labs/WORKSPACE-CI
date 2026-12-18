'use client'

import clsx from 'clsx'
import type { ReactNode, UIEvent } from 'react'

export interface PanelProps {
  anchor: 'bottom-left' | 'bottom-right'
  width?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  collapsedContent: ReactNode
  children: ReactNode
  leftOffset?: string
}

export function Panel({
  anchor,
  width = 'w-96',
  open,
  onOpenChange,
  collapsedContent,
  children,
  leftOffset = 'left-72',
}: PanelProps) {
  const positionClass = anchor === 'bottom-left' ? leftOffset : 'right-4'
  if (!open) {
    return (
      <button
        onClick={() => onOpenChange(true)}
        className={clsx(
          'fixed bottom-4 z-50 flex items-center gap-2 rounded-full border border-border bg-surface-2/80 px-4 py-2 text-accent shadow-lg backdrop-blur-xl transition-all hover:bg-surface-1/80',
          positionClass,
        )}
      >
        {collapsedContent}
      </button>
    )
  }
  return (
    <div
      className={clsx(
        'fixed bottom-4 z-50 flex max-h-[80vh] flex-col overflow-hidden rounded-xl border border-border bg-panel/95 shadow-lg backdrop-blur-xl',
        positionClass,
        width,
      )}
    >
      {children}
    </div>
  )
}

export interface PanelHeaderProps {
  icon: ReactNode
  title: string
  badge?: ReactNode
  actions?: ReactNode
  onCollapse: () => void
  className?: string
}

const ChevronDownIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
  </svg>
)

export function PanelHeader({ icon, title, badge, actions, onCollapse, className }: PanelHeaderProps) {
  return (
    <div className={clsx('flex shrink-0 items-center justify-between border-b border-border bg-panel px-4 py-2.5', className)}>
      <div className="flex items-center gap-2">
        {icon}
        <h3 className="text-sm font-bold text-text">{title}</h3>
        {badge}
      </div>
      <div className="flex items-center gap-1">
        {actions}
        <button
          onClick={onCollapse}
          className="text-muted transition-all hover:text-text"
          aria-label="Collapse panel"
        >
          <ChevronDownIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

export interface PanelBodyProps {
  onScrollEnd?: () => void
  emptyMessage?: string
  isEmpty?: boolean
  children: ReactNode
  className?: string
}

export function PanelBody({
  onScrollEnd,
  emptyMessage = 'No items found',
  isEmpty = false,
  children,
  className,
}: PanelBodyProps) {
  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    if (!onScrollEnd) return
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget
    if (scrollHeight - scrollTop <= clientHeight + 50) onScrollEnd()
  }
  return (
    <div className={clsx('scrollbar-thin flex-1 overflow-y-auto', className)} onScroll={handleScroll}>
      {isEmpty ? <div className="py-8 text-center text-xs text-muted">{emptyMessage}</div> : children}
    </div>
  )
}

export interface PanelFooterProps {
  left?: ReactNode
  right?: ReactNode
  className?: string
}

export function PanelFooter({ left, right, className }: PanelFooterProps) {
  return (
    <div
      className={clsx(
        'flex shrink-0 items-center justify-between border-t border-border bg-panel/70 px-3 py-1.5 text-[10px] text-muted',
        className,
      )}
    >
      <span>{left}</span>
      <span>{right}</span>
    </div>
  )
}
