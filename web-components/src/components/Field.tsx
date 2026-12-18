'use client'

import { useEffect, useRef } from 'react'
import clsx from 'clsx'

export interface FieldTooltip {
  short: string
  detailed: string
}

export interface FieldProps {
  label: string
  htmlFor?: string
  required?: boolean
  error?: string
  hint?: string
  tooltip?: FieldTooltip
  children: React.ReactNode
  className?: string
}

export function Field({ label, htmlFor, required = false, error, hint, tooltip, children, className }: FieldProps) {
  return (
    <div className={clsx('space-y-1', className)}>
      {tooltip ? (
        <div className="group/field-label flex w-fit cursor-default items-center gap-1" title={tooltip.detailed}>
          <label htmlFor={htmlFor} className="cursor-default text-[11px] font-medium text-muted">
            {label}
            {required && <span className="ml-0.5 text-error">*</span>}
          </label>
          <span className="inline-flex h-3.5 w-3.5 select-none items-center justify-center rounded-full bg-surface-2 text-[9px] font-bold leading-none text-muted transition-colors group-hover/field-label:bg-accent/20 group-hover/field-label:text-accent">
            ?
          </span>
        </div>
      ) : (
        <label htmlFor={htmlFor} className="block text-[11px] font-medium text-muted">
          {label}
          {required && <span className="ml-0.5 text-error">*</span>}
        </label>
      )}
      {children}
      {error && <p className="text-[10px] text-error">{error}</p>}
      {hint && !error && <p className="text-[10px] text-muted">{hint}</p>}
    </div>
  )
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean
}

export function Input({ error, className, ...props }: InputProps) {
  return (
    <input
      className={clsx(
        'w-full rounded-sm border bg-panel px-3 py-2 text-sm text-text focus:outline-none focus:ring-1 disabled:cursor-not-allowed disabled:opacity-50',
        error ? 'border-error focus:ring-error' : 'border-border focus:ring-accent',
        className,
      )}
      {...props}
    />
  )
}

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean
}

export function Textarea({ error, className, ...props }: TextareaProps) {
  return (
    <textarea
      className={clsx(
        'w-full resize-none rounded-sm border bg-panel px-3 py-2 text-sm text-text focus:outline-none focus:ring-1 disabled:cursor-not-allowed disabled:opacity-50',
        error ? 'border-error focus:ring-error' : 'border-border focus:ring-accent',
        className,
      )}
      {...props}
    />
  )
}

export function useFocusTrap(active: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!active) return
    ref.current?.focus()
  }, [active])
  return ref
}
