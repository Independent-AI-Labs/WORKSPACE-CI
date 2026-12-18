import { useCallback } from 'react'

export type DropdownAlign = 'left' | 'right' | 'center'
export type DropdownPlacement = 'below' | 'above'

export interface DropdownPosition {
  top: number
  left: number
  placement: DropdownPlacement
}

export interface DropdownPositionOpts {
  align?: DropdownAlign
  gap?: number
  margin?: number
  preferAbove?: boolean
  matchWidth?: boolean
}

export function useDropdownPosition() {
  return useCallback(
    (anchor: DOMRect, drop: DOMRect, opts?: DropdownPositionOpts): DropdownPosition => {
      const align = opts?.align ?? 'left'
      const gap = opts?.gap ?? 4
      const margin = opts?.margin ?? 8
      const preferAbove = opts?.preferAbove ?? false

      const vw = window.innerWidth
      const vh = window.innerHeight

      const spaceBelow = vh - anchor.bottom - gap
      const spaceAbove = anchor.top - gap
      const fitsBelow = spaceBelow >= drop.height + margin
      const fitsAbove = spaceAbove >= drop.height + margin

      let placement: DropdownPlacement
      if (preferAbove) {
        placement = fitsAbove ? 'above' : fitsBelow ? 'below' : 'above'
      } else {
        placement = fitsBelow ? 'below' : fitsAbove ? 'above' : 'below'
      }

      let top = placement === 'below' ? anchor.bottom + gap : anchor.top - gap - drop.height
      top = Math.max(margin, Math.min(top, vh - drop.height - margin))

      let left: number
      switch (align) {
        case 'right':
          left = anchor.right - drop.width
          break
        case 'center':
          left = anchor.left + (anchor.width - drop.width) / 2
          break
        default:
          left = anchor.left
      }
      left = Math.max(margin, Math.min(left, vw - drop.width - margin))

      return { top, left, placement }
    },
    [],
  )
}
