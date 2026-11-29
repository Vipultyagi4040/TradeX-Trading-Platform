import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

export function DataTable({
  columns = [],
  data = [],
  sortKey,
  sortDirection = 'asc',
  onSort,
  keyExtractor = (row, i) => row.id || row.symbol || i,
  emptyMessage = 'No records found',
  className = '',
  stickyHeader = false,
  rowClassName,
  onRowClick,
}) {
  return (
    <div className={`liquid-glass w-full overflow-x-auto rounded-card ${className}`}>
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr
            className={`border-b border-border-subtle bg-[var(--glass-bg-subtle)] text-content-secondary ${stickyHeader ? 'sticky top-0 z-10 backdrop-blur-md' : ''}`}
          >
            {columns.map((col) => {
              const isSorted = sortKey && col.key === sortKey;
              const canSort = Boolean(onSort && col.sortable);

              return (
                <th
                  key={col.key || col.header}
                  scope="col"
                  className={`px-3.5 py-3 font-semibold uppercase tracking-wider ${
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                  } ${col.headerClassName || ''}`}
                >
                  {canSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(col.key)}
                      className={`inline-flex items-center gap-1 hover:text-content-primary transition-colors ${
                        col.align === 'right' ? 'flex-row-reverse' : ''
                      }`}
                    >
                      <span>{col.header}</span>
                      {isSorted ? (
                        sortDirection === 'asc' ? (
                          <ArrowUp className="h-3.5 w-3.5 text-brand" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5 text-brand" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 text-content-muted opacity-60" />
                      )}
                    </button>
                  ) : (
                    <span>{col.header}</span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle text-content-primary">
          {data.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="py-10 text-center text-content-muted">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row, idx) => {
              const key = keyExtractor(row, idx);
              const customRowClass =
                typeof rowClassName === 'function' ? rowClassName(row, idx) : rowClassName || '';
              const isClickable = Boolean(onRowClick);

              return (
                <tr
                  key={key}
                  onClick={isClickable ? () => onRowClick(row) : undefined}
                  className={`transition-colors hover:bg-[var(--glass-bg-hover)] ${
                    isClickable ? 'cursor-pointer' : ''
                  } ${customRowClass}`}
                >
                  {columns.map((col) => {
                    const value = col.accessor ? col.accessor(row) : row[col.key];
                    return (
                      <td
                        key={col.key || col.header}
                        className={`px-3.5 py-3 whitespace-nowrap ${
                          col.align === 'right'
                            ? 'text-right'
                            : col.align === 'center'
                              ? 'text-center'
                              : 'text-left'
                        } ${col.cellClassName || ''}`}
                      >
                        {col.render ? col.render(value, row, idx) : value}
                      </td>
                    );
                  })}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
