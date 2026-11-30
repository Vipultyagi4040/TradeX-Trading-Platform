import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

function SortHeaderButton({ col, sortKey, sortDirection, onSort }) {
  const isSorted = sortKey && col.key === sortKey;
  return (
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
          <ArrowUp className="h-3 w-3 text-brand" aria-hidden="true" />
        ) : (
          <ArrowDown className="h-3 w-3 text-brand" aria-hidden="true" />
        )
      ) : (
        <ArrowUpDown className="h-3 w-3 opacity-55" aria-hidden="true" />
      )}
    </button>
  );
}

/**
 * Glassy workspace data table featuring pill-rounded column headers and sortable fields.
 */
export function GlassTable({
  columns = [],
  data = [],
  sortKey,
  sortDirection = 'asc',
  onSort,
  keyExtractor = (row, idx) => row.id || row._id || row.symbol || idx,
  emptyMessage = 'No matching records.',
  className = '',
  rowClassName,
  onRowClick,
}) {
  return (
    <div className={`gd-table-scroll ${className}`}>
      <table>
        <thead>
          <tr>
            {columns.map((col) => {
              const canSort = Boolean(onSort && col.sortable);
              const alignClass =
                col.align === 'right'
                  ? '!text-right'
                  : col.align === 'center'
                    ? '!text-center'
                    : '';
              return (
                <th
                  key={col.key || col.header}
                  scope="col"
                  className={`${alignClass} ${col.headerClassName || ''}`}
                >
                  {canSort ? (
                    <SortHeaderButton
                      col={col}
                      sortKey={sortKey}
                      sortDirection={sortDirection}
                      onSort={onSort}
                    />
                  ) : (
                    <span>{col.header}</span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {data.length === 0 ? (
            <tr>
              <td colSpan={Math.max(1, columns.length)} className="gd-empty text-center">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row, idx) => {
              const key = keyExtractor(row, idx);
              const customClass =
                typeof rowClassName === 'function' ? rowClassName(row, idx) : rowClassName || '';
              return (
                <tr
                  key={key}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`transition-colors hover:bg-[var(--gd-inner)] ${
                    onRowClick ? 'cursor-pointer' : ''
                  } ${customClass}`}
                >
                  {columns.map((col) => {
                    const value = col.accessor ? col.accessor(row) : row[col.key];
                    const alignClass =
                      col.align === 'right'
                        ? '!text-right'
                        : col.align === 'center'
                          ? '!text-center'
                          : '';
                    return (
                      <td
                        key={col.key || col.header}
                        className={`${alignClass} ${col.cellClassName || ''}`}
                      >
                        {value}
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
