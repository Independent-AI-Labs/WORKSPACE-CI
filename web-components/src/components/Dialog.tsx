'use client'

import { useCallback, useEffect, useId, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'

export interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  titleIcon?: ReactNode
  width?: string
  children: ReactNode
}

export function Dialog({ open, onClose, title, titleIcon, width = 'max-w-md', children }: DialogProps) {
  const titleId = useId()
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    },
    [onClose],
  )

  useEffect(() => {
    if (!open) return
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, handleKeyDown])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center animate-fade-in"
      onClick={onClose}
      data-testid="dialog-backdrop"
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={clsx(
          'relative w-full mx-4 overflow-hidden rounded-xl border border-border bg-panel/95 shadow-lg backdrop-blur-xl animate-scale-in',
          width,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2">
            {titleIcon}
            <h2 id={titleId} className="text-sm font-bold text-text">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted transition-colors hover:text-text"
            aria-label="Close dialog"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export function DialogBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('px-5 py-4', className)}>{children}</div>
}

export function DialogFooter({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('flex gap-3 px-5 pb-5', className)}>{children}</div>
}

Dialog.displayName = 'Dialog'
