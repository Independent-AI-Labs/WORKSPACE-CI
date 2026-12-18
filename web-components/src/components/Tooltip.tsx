'use client'

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { useTooltipPosition, type Placement } from '../hooks/useTooltipPosition'

interface LegacyTooltipProps {
  text?: string
  html?: string
  children: ReactNode
  position?: 'top' | 'bottom'
}

interface RichTooltipProps {
  short: string
  detailed?: string
  detailedContent?: ReactNode
  placement?: Placement
  disabled?: boolean
  children: ReactElement
}

export type TooltipProps = LegacyTooltipProps | RichTooltipProps

const HIDE_DELAY_MS = 200
const GAP_PX = 4
const VIEWPORT_PAD = 8
const SHOW_DELAY = 300
const DETAIL_DELAY = 1600
const EXIT_MS = 80

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect
const emptySubscribe = () => () => {}

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}

function getPortalTarget(): HTMLElement {
  if (typeof document === 'undefined') return null as unknown as HTMLElement
  const dialog = document.querySelector('dialog[open]')
  if (dialog instanceof HTMLElement) return dialog
  return document.body
}

function LegacyTooltip({ text, html, children, position = 'top' }: LegacyTooltipProps) {
  const isClient = useIsClient()
  const tooltipId = useId()
  const [visible, setVisible] = useState(false)
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const triggerRef = useRef<HTMLSpanElement>(null)
  const tooltipRef = useRef<HTMLSpanElement>(null)

  const show = () => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current)
      hideTimer.current = null
    }
    setVisible(true)
  }
  const scheduleHide = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setVisible(false), HIDE_DELAY_MS)
  }

  useIsoLayoutEffect(() => {
    if (!visible || !triggerRef.current || !tooltipRef.current) return
    const triggerRect = triggerRef.current.getBoundingClientRect()
    const tooltipRect = tooltipRef.current.getBoundingClientRect()
    let top: number
    if (position === 'top') {
      top = triggerRect.top - tooltipRect.height - GAP_PX
      if (top < VIEWPORT_PAD) top = triggerRect.bottom + GAP_PX
    } else {
      top = triggerRect.bottom + GAP_PX
      if (top + tooltipRect.height > window.innerHeight - VIEWPORT_PAD) {
        top = triggerRect.top - tooltipRect.height - GAP_PX
      }
    }
    let left = triggerRect.left + triggerRect.width / 2 - tooltipRect.width / 2
    if (left < VIEWPORT_PAD) left = VIEWPORT_PAD
    if (left + tooltipRect.width > window.innerWidth - VIEWPORT_PAD) {
      left = window.innerWidth - tooltipRect.width - VIEWPORT_PAD
    }
    setCoords({ top, left })
  }, [visible, position, html, text])

  useEffect(() => {
    if (!visible) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVisible(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [visible])

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current)
    },
    [],
  )

  const tooltipStyle: CSSProperties = coords ? { top: coords.top, left: coords.left } : {}

  return (
    <>
      <span
        ref={triggerRef}
        className="tooltip-wrapper"
        tabIndex={0}
        onMouseEnter={show}
        onMouseLeave={scheduleHide}
        onFocus={show}
        onBlur={scheduleHide}
        {...(isClient ? { 'aria-describedby': tooltipId } : {})}
      >
        {children}
      </span>
      {isClient &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            ref={tooltipRef}
            role="tooltip"
            id={tooltipId}
            className={clsx('tooltip', `tooltip--${position}`, html && 'tooltip--html', visible && 'is-visible')}
            style={tooltipStyle}
            onMouseEnter={show}
            onMouseLeave={scheduleHide}
            {...(html ? { dangerouslySetInnerHTML: { __html: html } } : { children: text })}
          />,
          getPortalTarget(),
        )}
    </>
  )
}

function isInSafeZone(x: number, y: number, trigger: DOMRect, bubble: DOMRect): boolean {
  return (
    x >= Math.min(trigger.left, bubble.left) &&
    x <= Math.max(trigger.right, bubble.right) &&
    y >= Math.min(trigger.top, bubble.top) &&
    y <= Math.max(trigger.bottom, bubble.bottom)
  )
}

function fallbackCopy(text: string) {
  const ta = document.createElement('textarea')
  ta.value = text
  ta.style.position = 'fixed'
  ta.style.left = '-9999px'
  document.body.appendChild(ta)
  ta.select()
  document.execCommand('copy')
  document.body.removeChild(ta)
}

const CopyIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
    />
  </svg>
)
const CheckIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
  </svg>
)

const ENTER_TRANSFORM: Record<Placement, string> = {
  top: 'translateY(4px) scale(0.97)',
  bottom: 'translateY(-4px) scale(0.97)',
  left: 'translateX(4px) scale(0.97)',
  right: 'translateX(-4px) scale(0.97)',
}

type Phase = 'idle' | 'delay' | 'visible' | 'exiting'
const TOOLTIP_SHOW_EVENT = 'workspace-tooltip-show'

function RichTooltip({ short, detailed, detailedContent, placement = 'top', disabled = false, children }: RichTooltipProps) {
  const tooltipId = useId()
  const triggerRef = useRef<HTMLSpanElement | null>(null)
  const bubbleRef = useRef<HTMLDivElement | null>(null)
  const copyBtnRef = useRef<HTMLButtonElement | null>(null)
  const showTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const detailTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [showDetail, setShowDetail] = useState(false)
  const [copied, setCopied] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; actual: Placement } | null>(null)
  const calcPosition = useTooltipPosition()

  const goIdle = useCallback(() => {
    if (showTimer.current) { clearTimeout(showTimer.current); showTimer.current = null }
    if (detailTimer.current) { clearTimeout(detailTimer.current); detailTimer.current = null }
    if (exitTimer.current) { clearTimeout(exitTimer.current); exitTimer.current = null }
    setPhase('idle')
    setShowDetail(false)
    setCopied(false)
    setPos(null)
  }, [])

  useEffect(() => {
    const dismissOther = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== tooltipId) goIdle()
    }
    window.addEventListener(TOOLTIP_SHOW_EVENT, dismissOther)
    return () => window.removeEventListener(TOOLTIP_SHOW_EVENT, dismissOther)
  }, [goIdle, tooltipId])

  const goDelay = useCallback(() => {
    if (disabled) return
    window.dispatchEvent(new CustomEvent(TOOLTIP_SHOW_EVENT, { detail: tooltipId }))
    goIdle()
    setPhase('delay')
    showTimer.current = setTimeout(() => setPhase('visible'), SHOW_DELAY)
    if (detailed || detailedContent) detailTimer.current = setTimeout(() => setShowDetail(true), DETAIL_DELAY)
  }, [disabled, detailed, detailedContent, goIdle, tooltipId])

  const goExiting = useCallback(() => {
    if (detailTimer.current) { clearTimeout(detailTimer.current); detailTimer.current = null }
    setPhase('exiting')
    exitTimer.current = setTimeout(goIdle, EXIT_MS)
  }, [goIdle])

  const reposition = useCallback(() => {
    if (!triggerRef.current || !bubbleRef.current) return
    setPos(
      calcPosition(triggerRef.current.getBoundingClientRect(), bubbleRef.current.getBoundingClientRect(), placement),
    )
  }, [calcPosition, placement])

  useEffect(() => {
    if ((phase === 'visible' || phase === 'delay') && !pos) reposition()
  }, [phase, pos, reposition])
  useEffect(() => {
    if (phase === 'visible') reposition()
  }, [phase, showDetail, reposition])

  useEffect(() => {
    if (phase !== 'visible' && phase !== 'delay') return
    const onMove = (e: MouseEvent) => {
      if (!triggerRef.current) return
      if (!bubbleRef.current) {
        const r = triggerRef.current.getBoundingClientRect()
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) goIdle()
        return
      }
      if (!isInSafeZone(e.clientX, e.clientY, triggerRef.current.getBoundingClientRect(), bubbleRef.current.getBoundingClientRect())) {
        goExiting()
      }
    }
    document.addEventListener('mousemove', onMove)
    return () => document.removeEventListener('mousemove', onMove)
  }, [phase, goIdle, goExiting])

  useEffect(() => {
    if (phase === 'idle') return
    const handler = (e: MouseEvent) => {
      if (copyBtnRef.current?.contains(e.target as Node)) return
      goIdle()
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [phase, goIdle])

  useEffect(
    () => () => {
      if (showTimer.current) clearTimeout(showTimer.current)
      if (detailTimer.current) clearTimeout(detailTimer.current)
      if (exitTimer.current) clearTimeout(exitTimer.current)
    },
    [],
  )

  const handleCopy = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      e.preventDefault()
      if (!detailed) return
      if (navigator.clipboard) navigator.clipboard.writeText(detailed).catch(() => fallbackCopy(detailed))
      else fallbackCopy(detailed)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    },
    [detailed],
  )

  useEffect(() => {
    const child = triggerRef.current?.firstElementChild as HTMLElement | null
    if (!child || child.hasAttribute('aria-label')) return
    child.setAttribute('aria-label', short)
    return () => {
      child.removeAttribute('aria-label')
    }
  }, [short, children])

  const child = (
    <span
      ref={(node) => {
        triggerRef.current = node
      }}
      className="inline-flex"
      onMouseEnter={(e) => {
        if (phase === 'idle' && e.buttons === 0) goDelay()
      }}
      onMouseDown={() => goIdle()}
      onFocus={() => {
        if (phase === 'idle') goDelay()
      }}
      onBlur={() => goExiting()}
    >
      {children}
    </span>
  )

  const isOpen = phase === 'visible' || phase === 'exiting' || phase === 'delay'
  const bubble = isOpen ? (
    <div
      ref={bubbleRef}
      role="tooltip"
      style={{
        position: 'fixed',
        top: pos?.top ?? -9999,
        left: pos?.left ?? -9999,
        zIndex: 99999,
        pointerEvents: 'none',
        ...(phase === 'exiting'
          ? { animation: `tooltip-exit ${EXIT_MS}ms ease-in forwards` }
          : phase === 'visible'
            ? {
                animationName: 'tooltip-enter',
                animationDuration: '0.1s',
                animationTimingFunction: 'ease-out',
                animationFillMode: 'both',
                ['--tw-enter-from' as string]: ENTER_TRANSFORM[pos?.actual ?? placement],
              }
            : { opacity: 0 }),
      }}
      className={clsx(
        'rounded-lg border border-border bg-surface-2/95 px-2.5 py-1.5 shadow-lg backdrop-blur-sm',
        showDetail && (detailed || detailedContent)
          ? detailedContent
            ? 'w-max max-w-[90vw]'
            : 'max-w-[320px]'
          : 'max-w-[200px]',
      )}
    >
      <p className="whitespace-nowrap text-[11px] font-medium leading-tight text-text">{short}</p>
      {(detailed || detailedContent) && (
        <div className={showDetail ? 'mt-1' : 'hidden'}>
          <div className="flex items-start gap-1">
            <div className="flex-1 whitespace-normal text-[11px] leading-relaxed text-muted">{detailedContent ?? detailed}</div>
            {detailed && (
              <button
                ref={copyBtnRef}
                onMouseDown={handleCopy}
                className="mt-px shrink-0 rounded-sm p-0.5 text-muted transition-colors hover:text-accent"
                style={{ pointerEvents: 'auto' }}
                aria-label="Copy tooltip detail"
              >
                {copied ? <CheckIcon className="h-3 w-3 text-ok" /> : <CopyIcon className="h-3 w-3" />}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  ) : null

  return (
    <>
      {child}
      {bubble && createPortal(bubble, document.body)}
    </>
  )
}

export function Tooltip(props: TooltipProps) {
  if ('short' in props) return <RichTooltip {...props} />
  return <LegacyTooltip {...props} />
}
