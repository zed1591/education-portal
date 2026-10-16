import { useState, useMemo } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { EmptyState } from './EmptyState'

interface DataTableProps {
  headers: string[]
  rows: (string | number)[][]
  emptyMessage?: string
  emptyTitle?: string
  rowKey?: (row: (string | number)[], index: number) => string
  selectedRowIds?: Set<string>
  onToggleRow?: (rowId: string) => void
  onToggleAllRows?: (rowIds: string[]) => void
  loading?: boolean
  sortLabel?: string
  selectAllLabel?: string
  selectRowLabel?: string
}

type SortConfig = {
  key: number
  direction: 'asc' | 'desc' | null
}

export function DataTable({ 
  headers, 
  rows, 
  emptyMessage = 'No items to display',
  emptyTitle = 'No data available',
  rowKey, 
  selectedRowIds, 
  onToggleRow, 
  onToggleAllRows,
  loading = false,
  sortLabel = 'Sort',
  selectAllLabel = 'Select all rows',
  selectRowLabel = 'Select row',
}: DataTableProps) {
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: -1, direction: null })
  const selectable = Boolean(selectedRowIds && onToggleRow)

  const sortedRows = useMemo(() => {
    if (sortConfig.direction === null) return rows

    return [...rows].sort((a, b) => {
      const aValue = a[sortConfig.key]
      const bValue = b[sortConfig.key]

      if (aValue < bValue) {
        return sortConfig.direction === 'asc' ? -1 : 1
      }
      if (aValue > bValue) {
        return sortConfig.direction === 'asc' ? 1 : -1
      }
      return 0
    })
  }, [rows, sortConfig])

  const requestSort = (index: number) => {
    let direction: 'asc' | 'desc' | null = 'asc'
    if (sortConfig.key === index && sortConfig.direction === 'asc') {
      direction = 'desc'
    } else if (sortConfig.key === index && sortConfig.direction === 'desc') {
      direction = null
    }
    setSortConfig({ key: index, direction })
  }

  const getSortIcon = (index: number) => {
    if (sortConfig.key !== index || sortConfig.direction === null) {
      return <ArrowUpDown size={14} className="sort-icon-muted" />
    }
    return sortConfig.direction === 'asc' ? (
      <ArrowUp size={14} className="sort-icon-active" />
    ) : (
      <ArrowDown size={14} className="sort-icon-active" />
    )
  }

  const rowIdFor = (row: (string | number)[], index: number) => rowKey?.(row, index) ?? String(row[0])
  const sortedRowIds = sortedRows.map(rowIdFor)
  const allSelected = selectable && sortedRowIds.length > 0 && sortedRowIds.every((id) => selectedRowIds?.has(id))
  const someSelected = selectable && sortedRowIds.some((id) => selectedRowIds?.has(id))

  return (
    <div
      className="table-wrap"
      role="region"
      aria-label={`${headers.join(', ')} table`}
      tabIndex={0}
    >
      <table>
        <thead>
          <tr>
            {selectable && (
              <th scope="col" className="selection-cell">
                <input
                  type="checkbox"
                  aria-label={selectAllLabel}
                  checked={allSelected}
                  disabled={loading}
                  ref={(input) => {
                    if (input) input.indeterminate = Boolean(!allSelected && someSelected)
                  }}
                  onChange={() => onToggleAllRows?.(sortedRowIds)}
                />
              </th>
            )}
            {headers.map((header, index) => (
              <th key={header} scope="col"
                aria-sort={sortConfig.key === index ? (sortConfig.direction === 'asc' ? 'ascending' : sortConfig.direction === 'desc' ? 'descending' : 'none') : undefined}
              >
                <button
                  type="button"
                  className="sort-button"
                  onClick={() => requestSort(index)}
                  disabled={loading}
                  aria-label={`${sortLabel} ${header}`}
                >
                  {header}
                  {getSortIcon(index)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedRows.length === 0 ? (
            <tr>
              <td className="empty-cell" colSpan={headers.length + (selectable ? 1 : 0)}>
                <EmptyState 
                  title={emptyTitle}
                  message={emptyMessage} 
                />
              </td>
            </tr>
          ) : (
            sortedRows.map((row, index) => {
              const rowId = rowIdFor(row, index)
              return (
              <tr key={`${rowId}-${index}`} className={loading ? 'opacity-50' : ''}>
                {selectable && (
                  <td className="selection-cell">
                    <input
                      type="checkbox"
                      aria-label={`${selectRowLabel} ${rowId}`}
                      disabled={loading}
                      checked={selectedRowIds?.has(rowId) ?? false}
                      onChange={() => onToggleRow?.(rowId)}
                    />
                  </td>
                )}
                {row.map((cell, cellIndex) => (
                  <td key={`${cell}-${cellIndex}`}>{cell}</td>
                ))}
              </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
