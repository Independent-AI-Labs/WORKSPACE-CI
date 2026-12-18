'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { useDropdownPosition, type DropdownPlacement } from '../hooks/useDropdownPosition'

export interface SelectOption {
  value: string
  label: string
}

export interface SelectProps {
  value: string
  onChange: (value: string) => void
  options: string[] | SelectOption[]
  loading?: boolean
  prompt?: string
  disabled?: boolean
  searchable?: boolean
  className?: string
}

const ChevronDownIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
  </svg>
)
const SearchIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
  </svg>
)
const LoaderIcon = ({ className }: { className?: string }) => (
  <svg className={clsx('animate-spin', className)} fill="none" viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
  </svg>
)

const normalizeOptions = (options: string[] | SelectOption[]): SelectOption[] =>
  options.length === 0
    ? []
    : typeof options[0] === 'string'
      ? (options as string[]).map((opt) => ({ value: opt, label: opt }))
      : (options as SelectOption[])

export function Select({
  value,
  onChange,
  options: rawOptions,
  loading = false,
  prompt = 'Select...',
  disabled = false,
  searchable = true,
  className,
}: SelectProps) {
  const options = normalizeOptions(rawOptions)
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [highlightIndex, setHighlightIndex] = useState(0)
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number; placement: DropdownPlacement }>({
    top: 0,
    left: 0,
    width: 0,
    placement: 'below',
  })
  const containerRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const calcPos = useDropdownPosition()
  const filtered = options.filter((opt) => opt.label.toLowerCase().includes(search.toLowerCase()))
  const selectedOption = options.find((opt) => opt.value === value)

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(target)
      ) {
        setOpen(false)
        setSearch('')
      }
    }
    document.addEventListener('mousedown', handleClickOutside, true)
    return () => document.removeEventListener('mousedown', handleClickOutside, true)
  }, [])

  const updatePosition = useCallback(() => {
    if (!open || !containerRef.current || !dropdownRef.current) return
    const anchorRect = containerRef.current.getBoundingClientRect()
    const dropRect = dropdownRef.current.getBoundingClientRect()
    const pos = calcPos(anchorRect, dropRect)
    setDropdownPos({ ...pos, width: anchorRect.width })
  }, [open, calcPos, setDropdownPos])

  useLayoutEffect(updatePosition, [updatePosition])
  useEffect(updatePosition, [updatePosition, filtered.length])

  useEffect(() => {
    if (open && inputRef.current && searchable) inputRef.current.focus()
  }, [open, searchable])

  const handleSelect = useCallback(
    (opt: SelectOption) => {
      onChange(opt.value)
      setOpen(false)
      setSearch('')
    },
    [onChange, setOpen, setSearch],
  )

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault()
        setOpen(true)
      }
      return
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setHighlightIndex((i) => Math.min(i + 1, filtered.length - 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setHighlightIndex((i) => Math.max(i - 1, 0))
        break
      case 'Enter':
        e.preventDefault()
        if (filtered[highlightIndex]) handleSelect(filtered[highlightIndex])
        break
      case 'Escape':
        e.preventDefault()
        setOpen(false)
        setSearch('')
        break
    }
  }

  return (
    <div ref={containerRef} className={clsx('relative', className)}>
      <button
        type="button"
        onClick={() => !disabled && setOpen(!open)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        className="flex w-full items-center justify-between rounded-sm border border-border bg-panel px-3 py-2 text-sm text-text focus:outline-none focus:ring-1 focus:ring-accent disabled:opacity-50"
      >
        <span className={selectedOption ? 'text-text' : 'text-muted'}>{selectedOption?.label || prompt}</span>
        {loading ? (
          <LoaderIcon className="h-4 w-4 text-muted" />
        ) : (
          <ChevronDownIcon className={clsx('h-4 w-4 text-muted transition-transform', open && 'rotate-180')} />
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={dropdownRef}
            className="overflow-hidden rounded-lg border border-border bg-panel shadow-lg animate-scale-in"
            style={{ position: 'fixed', top: dropdownPos.top, left: dropdownPos.left, width: dropdownPos.width, zIndex: 9000 }}
          >
            {searchable && (
              <div className="border-b border-border p-2">
                <div className="relative">
                  <SearchIcon className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    ref={inputRef}
                    type="text"
                    value={search}
                    onChange={(e) => {
                    setSearch(e.target.value)
                    setHighlightIndex(0)
                  }}
                    onKeyDown={handleKeyDown}
                    aria-label="Search options"
                    className="w-full rounded-sm border border-border bg-panel py-1.5 pl-8 pr-3 text-sm text-text focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
              </div>
            )}
            <div className="scrollbar-thin max-h-48 overflow-y-auto">
              {filtered.length === 0 ? (
                <div className="px-3 py-2 text-sm text-muted">No results</div>
              ) : (
                filtered.map((opt, idx) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelect(opt)}
                    className={clsx(
                      'w-full px-3 py-2 text-left text-sm transition-colors',
                      idx === highlightIndex
                        ? 'bg-accent text-bg'
                        : opt.value === value
                          ? 'bg-surface-2 text-accent'
                          : 'text-text hover:bg-surface-2',
                    )}
                  >
                    {opt.label}
                  </button>
                ))
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
