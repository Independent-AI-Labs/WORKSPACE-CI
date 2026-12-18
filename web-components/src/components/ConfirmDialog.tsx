'use client'

import { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'

export interface ConfirmDialogProps {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'danger' | 'warning' | 'default'
}

const variantStyles = {
  danger: { iconBg: 'bg-error/20', iconColor: 'text-error', confirmBtn: 'bg-error text-bg hover:bg-error/90' },
  warning: { iconBg: 'bg-warn/20', iconColor: 'text-warn', confirmBtn: 'bg-warn text-bg hover:bg-warn/90' },
  default: { iconBg: 'bg-accent/20', iconColor: 'text-accent', confirmBtn: 'bg-accent text-bg hover:bg-accent/90' },
}

const WarningIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
    />
  </svg>
)
const TrashIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
    />
  </svg>
)
const CloseIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
  </svg>
)

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
}: ConfirmDialogProps) {
  if (!open) return null
  const styles = variantStyles[variant]
  const Icon = variant === 'danger' ? TrashIcon : WarningIcon

  const handleConfirm = () => {
    onConfirm()
    onClose()
  }

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center animate-fade-in" onClick={onClose}>
      <div className="absolute inset-0 bg-black/70" />
      <div
        className="relative mx-4 w-full max-w-sm overflow-hidden rounded-xl border border-border bg-panel shadow-lg animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute right-3 top-3 text-muted transition-colors hover:text-text"
          aria-label="Close dialog"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
        <div className="p-6">
          <div className="flex items-start gap-4">
            <div className={clsx('rounded-full p-3', styles.iconBg)}>
              <Icon className={clsx('h-6 w-6', styles.iconColor)} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="mb-1 text-base font-bold text-text">{title}</h3>
              <p className="text-sm text-muted">{message}</p>
            </div>
          </div>
        </div>
        <div className="flex gap-3 px-6 pb-6">
          <button
            onClick={onClose}
            className="flex-1 rounded-lg bg-surface-2 py-2.5 text-sm font-medium text-text transition-colors hover:bg-surface-1"
          >
            {cancelLabel}
          </button>
          <button
            onClick={handleConfirm}
            className={clsx('flex-1 rounded-lg py-2.5 text-sm font-medium transition-colors', styles.confirmBtn)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function useConfirmDialog() {
  const [state, setState] = useState<{
    open: boolean
    title: string
    message: string
    variant: 'danger' | 'warning' | 'default'
    onConfirm: () => void
  }>({ open: false, title: '', message: '', variant: 'danger', onConfirm: () => {} })

  const confirm = useCallback(
    (options: { title: string; message: string; variant?: 'danger' | 'warning' | 'default' }): Promise<boolean> =>
      new Promise((resolve) => {
        setState({
          open: true,
          title: options.title,
          message: options.message,
          variant: options.variant || 'danger',
          onConfirm: () => resolve(true),
        })
      }),
    [],
  )

  const close = useCallback(() => setState((s) => ({ ...s, open: false })), [])

  const dialogProps: ConfirmDialogProps = {
    open: state.open,
    onClose: close,
    onConfirm: state.onConfirm,
    title: state.title,
    message: state.message,
    variant: state.variant,
  }

  return { confirm, dialogProps, ConfirmDialog }
}
