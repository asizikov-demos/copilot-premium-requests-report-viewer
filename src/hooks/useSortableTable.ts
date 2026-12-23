import { useState, useMemo, useCallback } from 'react';

export type SortDirection = 'asc' | 'desc';

interface SortState<T extends string = string> {
  sortBy: T | null;
  sortDirection: SortDirection;
}

interface UseSortableTableParams<Row, ColumnKey extends string> {
  data: Row[];
  defaultSort?: { column: ColumnKey; direction?: SortDirection };
  getSortableValue: (row: Row, column: ColumnKey) => number | string | undefined | null;
  columns: ColumnKey[]; // for validation / potential future features
  stable?: boolean; // default true
}

/** Sort state of one column, as `TableHeader` expects it. `null` means the column is not sorted. */
export interface ColumnSort {
  direction: SortDirection | null;
  onSort: () => void;
}

interface UseSortableTableResult<Row, ColumnKey extends string> extends SortState<ColumnKey> {
  sortedData: Row[];
  handleSort: (column: ColumnKey) => void;
  isSorted: (column: ColumnKey) => boolean;
  getColumnSort: (column: ColumnKey) => ColumnSort;
}

/**
 * Generic sorting hook with stable sort guarantee (default) and numeric-aware comparison.
 * Always returns a new sorted array when sort settings change; original data order preserved when unsorted.
 */
export function useSortableTable<Row, ColumnKey extends string>(params: UseSortableTableParams<Row, ColumnKey>): UseSortableTableResult<Row, ColumnKey> {
  const { data, defaultSort, getSortableValue } = params; // columns reserved for future validation
  const stable = params.stable !== false; // default true

  const [sortState, setSortState] = useState<SortState<ColumnKey>>({
    sortBy: defaultSort?.column ?? null,
    sortDirection: defaultSort?.direction ?? 'desc'
  });

  const { sortBy, sortDirection } = sortState;

  const handleSort = useCallback((column: ColumnKey) => {
    setSortState(prev => {
      if (prev.sortBy === column) {
        return {
          sortBy: prev.sortBy,
          sortDirection: prev.sortDirection === 'asc' ? 'desc' : 'asc'
        };
      }

      return {
        sortBy: column,
        sortDirection: 'desc'
      };
    });
  }, []);

  const isSorted = useCallback((column: ColumnKey) => sortBy === column, [sortBy]);

  const getColumnSort = useCallback((column: ColumnKey): ColumnSort => ({
    direction: sortBy === column ? sortDirection : null,
    onSort: () => handleSort(column),
  }), [sortBy, sortDirection, handleSort]);

  const sortedData = useMemo(() => {
    if (!sortBy) return data;
    const withIndex = data.map((row, index) => ({ row, index }));

    const compare = (a: typeof withIndex[number], b: typeof withIndex[number]) => {
      const aRaw = getSortableValue(a.row, sortBy);
      const bRaw = getSortableValue(b.row, sortBy);

      // Normalize values
      const aNum = typeof aRaw === 'string' ? parseFloat(aRaw) : aRaw;
      const bNum = typeof bRaw === 'string' ? parseFloat(bRaw) : bRaw;

      let cmp = 0;
      if (typeof aNum === 'number' && typeof bNum === 'number' && !Number.isNaN(aNum) && !Number.isNaN(bNum)) {
        // Guard against cases like Infinity - Infinity resulting in NaN.
        cmp = aNum === bNum ? 0 : aNum - bNum;
        if (Number.isNaN(cmp)) cmp = 0;
      } else {
        const aStr = String(aRaw ?? '').toLowerCase();
        const bStr = String(bRaw ?? '').toLowerCase();
        if (aStr < bStr) cmp = -1; else if (aStr > bStr) cmp = 1; else cmp = 0;
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    };

    withIndex.sort((a, b) => {
      const res = compare(a, b);
      if (res !== 0) return res;
      return stable ? a.index - b.index : 0;
    });
    return withIndex.map(w => w.row);
  }, [data, sortBy, sortDirection, getSortableValue, stable]);

  return { sortedData, sortBy, sortDirection, handleSort, isSorted, getColumnSort };
}
