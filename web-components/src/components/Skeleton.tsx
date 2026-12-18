import clsx from 'clsx'
import type { ReactNode } from 'react'

export interface SkeletonProps {
  className?: string
  width?: string
  height?: string
  rounded?: 'sm' | 'md' | 'lg' | 'full' | 'none'
}

const roundedStyles = { none: '', sm: 'rounded', md: 'rounded-md', lg: 'rounded-lg', full: 'rounded-full' }

export function Skeleton({ className, width, height, rounded = 'sm' }: SkeletonProps) {
  return <div className={clsx('animate-pulse bg-surface-2', roundedStyles[rounded], width, height, className)} />
}

export interface SkeletonListProps {
  count: number
  children: ReactNode
}

export function SkeletonList({ count, children }: SkeletonListProps) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <span key={i}>{children}</span>
      ))}
    </>
  )
}

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={clsx('space-y-2', className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className={clsx('h-4', i === lines - 1 ? 'w-3/4' : 'w-full')} />
      ))}
    </div>
  )
}

export function SkeletonAvatar({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizeStyles = { sm: 'h-8 w-8', md: 'h-10 w-10', lg: 'h-12 w-12' }
  return <Skeleton className={sizeStyles[size]} rounded="full" />
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={clsx('space-y-3 p-4', className)}>
      <div className="flex items-center gap-3">
        <SkeletonAvatar size="md" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-3 w-1/4" />
        </div>
      </div>
      <SkeletonText lines={2} />
    </div>
  )
}

export function useSkeletonRows(count: number) {
  return Array.from({ length: count }, (_, i) => i)
}
