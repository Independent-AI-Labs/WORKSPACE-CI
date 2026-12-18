'use client'

import { useState } from 'react'
import clsx from 'clsx'

const SearchIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
  </svg>
)
const FilterIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
    />
  </svg>
)

export interface FilterOption {
  value: string
  label: string
}

export interface FilterBarProps {
  options: FilterOption[]
  activeOption?: string
  onOptionChange: (value: string | undefined) => void
  searchPrompt?: string
  searchValue?: string
  onSearchChange?: (value: string) => void
  showAllOption?: boolean
  allLabel?: string
  className?: string
}

export function FilterBar({
  options,
  activeOption,
  onOptionChange,
  searchPrompt = 'Search',
  searchValue = '',
  onSearchChange,
  showAllOption = true,
  allLabel = 'All',
  className,
}: FilterBarProps) {
  const hasActiveFilter = !!activeOption || !!searchValue
  const [expanded, setExpanded] = useState(false)
  const activeLabel = activeOption ? options.find((o) => o.value === activeOption)?.label : undefined

  if (!expanded) {
    return (
      <div className={clsx('border-b border-border/60 px-3 py-1.5', className)}>
        <button
          onClick={() => setExpanded(true)}
          className="flex items-center gap-1.5 text-muted transition-colors hover:text-text"
        >
          <FilterIcon className={clsx('h-3 w-3', hasActiveFilter && 'text-accent')} />
          {hasActiveFilter ? (
            <span className="flex items-center gap-1">
              {activeLabel && (
                <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-medium text-bg">{activeLabel}</span>
              )}
              {searchValue && (
                <span className="max-w-[100px] truncate rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-text">
                  &quot;{searchValue}&quot;
                </span>
              )}
            </span>
          ) : (
            <span className="text-[10px] font-medium">Filter</span>
          )}
        </button>
      </div>
    )
  }

  return (
    <div className={clsx('space-y-1.5 border-b border-border/60 px-3 py-2', className)}>
      <div className="flex flex-wrap items-center gap-1">
        <button
          onClick={() => setExpanded(false)}
          className="mr-0.5 p-0.5 text-muted transition-colors hover:text-text"
          title="Collapse filters"
        >
          <FilterIcon className={clsx('h-3 w-3', hasActiveFilter && 'text-accent')} />
        </button>
        {showAllOption && (
          <button
            onClick={() => onOptionChange(undefined)}
            className={clsx(
              'rounded-full px-2 py-0.5 text-[10px] font-medium transition-all duration-150',
              !activeOption ? 'bg-accent text-bg' : 'bg-surface-2 text-muted hover:text-text',
            )}
          >
            {allLabel}
          </button>
        )}
        {options.map((opt) => (
          <button
            key={opt.value}
            onClick={() => onOptionChange(activeOption === opt.value ? undefined : opt.value)}
            className={clsx(
              'rounded-full px-2 py-0.5 text-[10px] font-medium transition-all duration-150',
              activeOption === opt.value ? 'bg-accent text-bg' : 'bg-surface-2 text-muted hover:text-text',
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>
      {onSearchChange && (
        <div className="relative">
          <SearchIcon className="absolute left-2 top-1.5 h-3 w-3 text-muted" />
          <input
            type="text"
            aria-label={searchPrompt}
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full rounded-sm border border-border bg-panel py-1 pl-6 pr-2 text-[11px] text-text focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
      )}
    </div>
  )
}
