import { useMemo } from 'react'

export interface PillSelectOption {
  value: string
  label: string
  group?: string
}

export interface PillSelectProps {
  options: PillSelectOption[]
  selected: string[]
  onChange: (selected: string[]) => void
  allLabel?: string
  noneLabel?: string
  renderWrapper?: (value: string, children: React.ReactNode) => React.ReactNode
}

export function PillSelect({
  options,
  selected,
  onChange,
  allLabel = 'all',
  noneLabel = 'none',
  renderWrapper,
}: PillSelectProps) {
  const selectedSet = useMemo(() => new Set(selected), [selected])
  const groups = useMemo(() => {
    const map = new Map<string, PillSelectOption[]>()
    for (const opt of options) {
      const key = opt.group ?? ''
      const list = map.get(key)
      if (list) list.push(opt)
      else map.set(key, [opt])
    }
    return map
  }, [options])

  const toggle = (value: string) => {
    onChange(selectedSet.has(value) ? selected.filter((v) => v !== value) : [...selected, value])
  }
  const selectGroup = (groupOpts: PillSelectOption[]) => {
    const values = new Set(groupOpts.map((o) => o.value))
    onChange([...selected.filter((v) => !values.has(v)), ...groupOpts.map((o) => o.value)])
  }
  const clearGroup = (groupOpts: PillSelectOption[]) => {
    const values = new Set(groupOpts.map((o) => o.value))
    onChange(selected.filter((v) => !values.has(v)))
  }

  return (
    <div className="space-y-2.5">
      {[...groups.entries()].map(([groupName, groupOpts]) => (
        <div key={groupName}>
          {groupName && (
            <div className="mb-1 flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">{groupName}</span>
              <span className="flex-1 border-t border-border" />
              <button type="button" onClick={() => selectGroup(groupOpts)} className="text-[9px] text-muted hover:text-text">
                {allLabel}
              </button>
              <button type="button" onClick={() => clearGroup(groupOpts)} className="text-[9px] text-muted hover:text-text">
                {noneLabel}
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-1">
            {groupOpts.map((opt) => {
              const isSelected = selectedSet.has(opt.value)
              const pill = (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggle(opt.value)}
                  className={
                    isSelected
                      ? 'rounded-sm border border-accent/50 bg-accent/20 px-1.5 py-0.5 text-[10px] font-medium text-accent transition-colors'
                      : 'rounded-sm border border-border bg-panel px-1.5 py-0.5 text-[10px] font-medium text-muted transition-colors hover:border-muted hover:text-text'
                  }
                >
                  {opt.label}
                </button>
              )
              return renderWrapper ? (
                <span key={opt.value}>{renderWrapper(opt.value, pill)}</span>
              ) : (
                pill
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
