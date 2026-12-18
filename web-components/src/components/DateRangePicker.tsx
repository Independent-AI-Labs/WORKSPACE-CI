'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { DayPicker } from 'react-day-picker'
import { endOfYear, startOfYear, subDays, subYears } from 'date-fns'
import clsx from 'clsx'
import { useDropdownPosition } from '../hooks/useDropdownPosition'
import { StackButton } from './StackButton'

const CalendarIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
  </svg>
)
const ChevronLeftIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
  </svg>
)
const ChevronRightIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
  </svg>
)

const UTC_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatUTCDate(date: Date, includeTime: boolean): string {
  const m = UTC_MONTHS[date.getUTCMonth()]
  const d = date.getUTCDate()
  const y = date.getUTCFullYear()
  if (!includeTime) return `${m} ${d}, ${y}`
  return `${m} ${d}, ${y} ${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`
}

function mergeDateTime(dayDate: Date, existingDate: Date | undefined): Date {
  return new Date(
    Date.UTC(
      dayDate.getFullYear(),
      dayDate.getMonth(),
      dayDate.getDate(),
      existingDate?.getUTCHours() ?? 0,
      existingDate?.getUTCMinutes() ?? 0,
      0,
      0,
    ),
  )
}

const snapMinutes = (minutes: number, step: number) => Math.floor(minutes / step) * step

function TimeInput({
  hours,
  minutes,
  stepMinutes,
  onChange,
}: {
  hours: number
  minutes: number
  stepMinutes: number
  onChange: (hours: number, minutes: number) => void
}) {
  const hourStep = stepMinutes >= 60 ? Math.floor(stepMinutes / 60) : 1
  const hourOptions = useMemo(() => {
    const opts: number[] = []
    for (let h = 0; h < 24; h += hourStep) opts.push(h)
    return opts
  }, [hourStep])
  const minuteOptions = useMemo(() => {
    if (stepMinutes >= 60) return null
    const opts: number[] = []
    for (let m = 0; m < 60; m += Math.max(1, stepMinutes)) opts.push(m)
    return opts
  }, [stepMinutes])

  const selectClass =
    'cursor-pointer rounded-sm border border-border bg-panel px-1.5 py-1 text-xs text-text focus:outline-none focus:ring-1 focus:ring-accent'

  return (
    <div className="mt-2 flex items-center gap-1.5 border-t border-border/50 pt-2">
      <span className="mr-auto text-[10px] uppercase tracking-wide text-muted">UTC</span>
      <select value={hours} onChange={(e) => onChange(Number(e.target.value), minuteOptions ? minutes : 0)} className={selectClass}>
        {hourOptions.map((h) => (
          <option key={h} value={h}>
            {String(h).padStart(2, '0')}
          </option>
        ))}
      </select>
      {minuteOptions && (
        <>
          <span className="text-xs font-bold text-muted">:</span>
          <select value={minutes} onChange={(e) => onChange(hours, Number(e.target.value))} className={selectClass}>
            {minuteOptions.map((m) => (
              <option key={m} value={m}>
                {String(m).padStart(2, '0')}
              </option>
            ))}
          </select>
        </>
      )}
    </div>
  )
}

export interface DateRangePickerProps {
  startDate: Date | undefined
  endDate: Date | undefined
  onStartDateChange: (date: Date | undefined) => void
  onEndDateChange: (date: Date | undefined) => void
  minDate?: Date
  maxDate?: Date
  showPresets?: boolean
  showTime?: boolean
  timeStepMinutes?: number
  className?: string
}

type ActivePicker = 'start' | 'end' | null
type Preset = { label: string; getDates: () => { start: Date; end: Date } }

const RELATIVE_PRESETS: Preset[] = [
  { label: '30d', getDates: () => ({ start: subDays(new Date(), 30), end: new Date() }) },
  { label: '90d', getDates: () => ({ start: subDays(new Date(), 90), end: new Date() }) },
  { label: '1y', getDates: () => ({ start: subYears(new Date(), 1), end: new Date() }) },
  { label: 'YTD', getDates: () => ({ start: startOfYear(new Date()), end: new Date() }) },
]
const FULL_YEAR_PRESETS: Preset[] = [
  { label: 'P1Y', getDates: () => ({ start: startOfYear(subYears(new Date(), 1)), end: endOfYear(subYears(new Date(), 1)) }) },
  { label: 'P2Y', getDates: () => ({ start: startOfYear(subYears(new Date(), 2)), end: endOfYear(subYears(new Date(), 1)) }) },
  { label: 'P3Y', getDates: () => ({ start: startOfYear(subYears(new Date(), 3)), end: endOfYear(subYears(new Date(), 1)) }) },
  { label: 'P5Y', getDates: () => ({ start: startOfYear(subYears(new Date(), 5)), end: endOfYear(subYears(new Date(), 1)) }) },
]

const dayPickerClassNames = {
  root: 'text-text',
  month_caption: 'flex justify-center items-center h-8 font-medium text-sm',
  nav: 'flex items-center justify-between absolute inset-x-0 top-0 h-8 px-1',
  button_previous: 'p-1 hover:bg-surface-2 rounded',
  button_next: 'p-1 hover:bg-surface-2 rounded',
  weekdays: 'flex',
  weekday: 'w-8 text-center text-xs text-muted font-medium',
  week: 'flex',
  day: 'w-8 h-8 text-center text-sm',
  day_button: 'w-full h-full rounded hover:bg-surface-2 disabled:opacity-30 disabled:hover:bg-transparent',
  selected: 'bg-accent text-bg hover:bg-accent/90',
  today: 'font-bold text-accent',
  outside: 'text-muted',
  disabled: 'text-muted',
}

const chevronComponent = {
  Chevron: ({ orientation }: { orientation?: string }) =>
    orientation === 'left' ? <ChevronLeftIcon className="h-4 w-4" /> : <ChevronRightIcon className="h-4 w-4" />,
}

export function DateRangePicker({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  maxDate = new Date(),
  showPresets = true,
  showTime = false,
  timeStepMinutes = 1,
  className,
}: DateRangePickerProps) {
  const [activePicker, setActivePicker] = useState<ActivePicker>(null)
  const [popoverPos, setPopoverPos] = useState({ top: 0, left: 0 })
  const containerRef = useRef<HTMLDivElement>(null)
  const startBtnRef = useRef<HTMLButtonElement>(null)
  const endBtnRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const calcPos = useDropdownPosition()
  const step = Math.max(1, timeStepMinutes)

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setActivePicker(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside, true)
    return () => document.removeEventListener('mousedown', handleClickOutside, true)
  }, [])

  const updatePosition = () => {
    if (!activePicker) return
    const btnRef = activePicker === 'start' ? startBtnRef : endBtnRef
    if (!btnRef.current || !popoverRef.current) return
    const anchorRect = btnRef.current.getBoundingClientRect()
    const dropRect = popoverRef.current.getBoundingClientRect()
    const pos = calcPos(anchorRect, dropRect, { align: activePicker === 'start' ? 'left' : 'right' })
    setPopoverPos({ top: pos.top, left: pos.left })
  }

  useLayoutEffect(updatePosition, [activePicker, calcPos])
  useEffect(updatePosition, [activePicker, calcPos])

  const handlePreset = (preset: Preset) => {
    const { start, end } = preset.getDates()
    onStartDateChange(start)
    onEndDateChange(end)
    setActivePicker(null)
  }
  const handleStartSelect = (date: Date | undefined) => {
    const merged = date ? mergeDateTime(date, showTime ? startDate : undefined) : undefined
    onStartDateChange(merged)
    if (merged && endDate && merged > endDate) onEndDateChange(undefined)
    if (!showTime) setActivePicker(null)
  }
  const handleEndSelect = (date: Date | undefined) => {
    const merged = date ? mergeDateTime(date, showTime ? endDate : undefined) : undefined
    onEndDateChange(merged)
    if (!showTime) setActivePicker(null)
  }
  const handleStartTime = (hours: number, minutes: number) => {
    if (!startDate) return
    const updated = new Date(startDate)
    updated.setUTCHours(hours, snapMinutes(minutes, step), 0, 0)
    onStartDateChange(updated)
  }
  const handleEndTime = (hours: number, minutes: number) => {
    if (!endDate) return
    const updated = new Date(endDate)
    updated.setUTCHours(hours, snapMinutes(minutes, step), 0, 0)
    onEndDateChange(updated)
  }

  const formatDate = (date: Date) => formatUTCDate(date, showTime)

  const renderPopover = (): ReactNode => {
    if (!activePicker) return null
    const isStart = activePicker === 'start'
    const selectedDate = isStart ? startDate : endDate
    const handleSelect = isStart ? handleStartSelect : handleEndSelect
    const handleTime = isStart ? handleStartTime : handleEndTime
    const disabledDays = isStart ? { after: maxDate } : [{ after: maxDate }, ...(startDate ? [{ before: startDate }] : [])]
    const defaultMonth = isStart ? startDate || subYears(new Date(), 1) : endDate || new Date()

    return createPortal(
      <div
        ref={popoverRef}
        className="rounded-lg border border-border bg-panel p-3 shadow-lg animate-scale-in"
        style={{ position: 'fixed', top: popoverPos.top, left: popoverPos.left, zIndex: 9000 }}
      >
        <DayPicker
          mode="single"
          selected={selectedDate}
          onSelect={handleSelect}
          disabled={disabledDays}
          defaultMonth={defaultMonth}
          components={chevronComponent}
          classNames={dayPickerClassNames}
        />
        {showTime && selectedDate && (
          <TimeInput
            hours={selectedDate.getUTCHours()}
            minutes={selectedDate.getUTCMinutes()}
            stepMinutes={step}
            onChange={handleTime}
          />
        )}
        {showTime && (
          <div className="mt-2 flex justify-end border-t border-border/50 pt-2">
            <button
              type="button"
              onClick={() => setActivePicker(null)}
              className="rounded-sm bg-accent px-3 py-1 text-xs font-medium text-bg transition-colors hover:bg-accent/90"
            >
              Done
            </button>
          </div>
        )}
      </div>,
      document.body,
    )
  }

  return (
    <div ref={containerRef} className={clsx('space-y-2', className)}>
      {showPresets && (
        <div className="flex flex-wrap items-center gap-1.5">
          {RELATIVE_PRESETS.map((preset) => (
            <StackButton key={preset.label} onClick={() => handlePreset(preset)}>
              {preset.label}
            </StackButton>
          ))}
          <span className="select-none px-0.5 text-xs text-muted">|</span>
          {FULL_YEAR_PRESETS.map((preset) => (
            <StackButton key={preset.label} onClick={() => handlePreset(preset)}>
              {preset.label}
            </StackButton>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ['start', startDate, startBtnRef, 'Start date', () => setActivePicker(activePicker === 'start' ? null : 'start')],
            ['end', endDate, endBtnRef, 'End date', () => setActivePicker(activePicker === 'end' ? null : 'end')],
          ] as const
        ).map(([which, date, btnRef, emptyLabel, onClick]) => (
          <button
            key={which}
            ref={btnRef}
            type="button"
            onClick={onClick}
            className={clsx(
              'flex w-full items-center gap-2 rounded-sm border bg-panel px-3 py-2 text-left text-sm transition-colors',
              activePicker === which ? 'border-accent ring-1 ring-accent' : 'border-border hover:border-muted',
            )}
          >
            <CalendarIcon className="h-4 w-4 shrink-0 text-muted" />
            <span className={date ? 'text-text' : 'text-muted'}>{date ? formatDate(date) : emptyLabel}</span>
            {showTime && date && <span className="ml-auto text-[10px] text-muted">UTC</span>}
          </button>
        ))}
      </div>
      {renderPopover()}
    </div>
  )
}
