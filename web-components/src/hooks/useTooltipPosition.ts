import { useCallback } from 'react'

export type Placement = 'top' | 'bottom' | 'left' | 'right'

interface Position {
  top: number
  left: number
  actual: Placement
}

const GAP = 8
const EDGE_MARGIN = 8

export function useTooltipPosition() {
  return useCallback(
    (triggerRect: DOMRect, bubbleRect: DOMRect, preferred: Placement): Position => {
      const vw = window.innerWidth
      const vh = window.innerHeight

      const fits = (p: Placement): boolean => {
        switch (p) {
          case 'top':
            return triggerRect.top - GAP - bubbleRect.height >= EDGE_MARGIN
          case 'bottom':
            return triggerRect.bottom + GAP + bubbleRect.height <= vh - EDGE_MARGIN
          case 'left':
            return triggerRect.left - GAP - bubbleRect.width >= EDGE_MARGIN
          case 'right':
            return triggerRect.right + GAP + bubbleRect.width <= vw - EDGE_MARGIN
        }
      }

      const order: Placement[] = [
        preferred,
        ...(['top', 'bottom', 'right', 'left'] as Placement[]).filter((p) => p !== preferred),
      ]
      const actual = order.find(fits) ?? preferred

      let top = 0
      let left = 0
      switch (actual) {
        case 'top':
          top = triggerRect.top - GAP - bubbleRect.height
          left = triggerRect.left + (triggerRect.width - bubbleRect.width) / 2
          break
        case 'bottom':
          top = triggerRect.bottom + GAP
          left = triggerRect.left + (triggerRect.width - bubbleRect.width) / 2
          break
        case 'left':
          top = triggerRect.top + (triggerRect.height - bubbleRect.height) / 2
          left = triggerRect.left - GAP - bubbleRect.width
          break
        case 'right':
          top = triggerRect.top + (triggerRect.height - bubbleRect.height) / 2
          left = triggerRect.right + GAP
          break
      }

      left = Math.max(EDGE_MARGIN, Math.min(left, vw - bubbleRect.width - EDGE_MARGIN))
      top = Math.max(EDGE_MARGIN, Math.min(top, vh - bubbleRect.height - EDGE_MARGIN))
      return { top, left, actual }
    },
    [],
  )
}
