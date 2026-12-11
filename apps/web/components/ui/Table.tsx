'use client'

import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Skeleton } from './primitives'

export interface Column<T> {
  key: string
  header: ReactNode
  render: (row: T) => ReactNode
  align?: 'left' | 'right'
  hideOnCard?: boolean
}

export function DataTable<T>({
  columns,
  rows,
  getKey,
  title,
  loading,
  empty,
  error,
  cardTitle,
  rowActions,
  className,
}: {
  columns: Array<Column<T>>
  rows: T[]
  getKey: (row: T) => string
  title?: string
  loading?: boolean
  empty?: ReactNode
  error?: ReactNode
  cardTitle?: (row: T) => ReactNode
  rowActions?: (row: T) => ReactNode
  className?: string
}) {
  return (
    <div className={cn('overflow-hidden rounded-[12px] border border-line bg-surface', className)}>
      <div className="hidden md:block">
        <table className="w-full">
          {title ? <caption className="sr-only">{title}</caption> : null}
          <thead>
            <tr className="bg-surface-sunken">
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(
                    'h-10 px-3 text-[12px] font-medium uppercase tracking-[0.04em] text-muted',
                    column.align === 'right' ? 'text-right' : 'text-left',
                  )}
                >
                  {column.header}
                </th>
              ))}
              {rowActions ? <th scope="col" className="h-10 px-3 text-right text-[12px] font-medium text-muted">—</th> : null}
            </tr>
          </thead>
          <tbody aria-busy={loading || undefined}>
            {loading ? (
              Array.from({ length: 6 }).map((_, index) => (
                <tr key={`skeleton-${index}`} className="h-12 border-t border-line-subtle">
                  {columns.map((column) => (
                    <td key={column.key} className="px-3 py-3">
                      <Skeleton />
                    </td>
                  ))}
                  {rowActions ? <td className="px-3" /> : null}
                </tr>
              ))
            ) : error ? (
              <tr className="border-t border-line-subtle">
                <td colSpan={columns.length + (rowActions ? 1 : 0)} className="px-3 py-6">
                  {error}
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr className="border-t border-line-subtle">
                <td colSpan={columns.length + (rowActions ? 1 : 0)} className="px-3 py-6">
                  {empty}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={getKey(row)} className="border-t border-line-subtle transition-colors hover:bg-surface-sunken">
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn('px-3 py-3 align-top text-[14px] leading-6 text-primary', column.align === 'right' && 'text-right')}
                    >
                      {column.render(row)}
                    </td>
                  ))}
                  {rowActions ? <td className="px-3 py-2 text-right align-top">{rowActions(row)}</td> : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="divide-y divide-line-subtle md:hidden" aria-busy={loading || undefined}>
        {loading ? (
          Array.from({ length: 3 }).map((_, index) => (
            <div key={`card-skeleton-${index}`} className="px-4 py-4">
              <Skeleton lines={3} />
            </div>
          ))
        ) : error ? (
          <div className="px-4 py-4">{error}</div>
        ) : rows.length === 0 ? (
          <div className="px-4 py-4">{empty}</div>
        ) : (
          rows.map((row) => (
            <div key={getKey(row)} className="px-4 py-3">
              {cardTitle ? <div className="mb-2 text-[15px] font-medium leading-6 text-primary">{cardTitle(row)}</div> : null}
              <div className="space-y-1">
                {columns
                  .filter((column) => !column.hideOnCard)
                  .slice(0, 3)
                  .map((column) => (
                    <div key={column.key} className="flex items-baseline justify-between gap-3 text-[12px] leading-5">
                      <span className="shrink-0 text-muted">{column.header}</span>
                      <span className={cn('min-w-0 text-right text-secondary', column.align === 'right' && 'mono')}>{column.render(row)}</span>
                    </div>
                  ))}
              </div>
              {rowActions ? <div className="mt-2 flex flex-wrap justify-end gap-2">{rowActions(row)}</div> : null}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
