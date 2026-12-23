'use client';

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { ArrowSwitchIcon, TriangleDownIcon, TriangleUpIcon } from '@primer/octicons-react';

import type { ColumnSort } from '@/hooks/useSortableTable';

export type TableDensity = 'normal' | 'compact';
export type TableColumnKind = 'text' | 'number';
type TableSection = 'head' | 'body' | 'foot';

const DensityContext = createContext<TableDensity>('normal');
const SectionContext = createContext<TableSection>('body');

const CELL_PADDING: Record<TableDensity, string> = {
  normal: 'px-5 py-3',
  compact: 'px-5 py-2',
};

const HEADER_TEXT = 'text-xs font-semibold uppercase tracking-wider text-(--fgColor-muted)';
const NUMBER_CELL = 'text-right font-mono tabular-nums';

function useCellPadding(): string {
  return CELL_PADDING[useContext(DensityContext)];
}

/** True once the element is wider than its scroll container. Requires ResizeObserver. */
function useHorizontalOverflow(ref: RefObject<HTMLElement | null>): boolean {
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => setOverflowing(element.scrollWidth > element.clientWidth));
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    return () => observer.disconnect();
  }, [ref]);

  return overflowing;
}

type TableNameProps =
  | { 'aria-label': string; 'aria-labelledby'?: never }
  | { 'aria-labelledby': string; 'aria-label'?: never };

type TableProps = TableNameProps & {
  /** `compact` for tables nested in an expanded row. */
  density?: TableDensity;
  /** Applied to the scroll container, e.g. `hidden sm:block`. */
  className?: string;
  'aria-describedby'?: string;
  children: ReactNode;
};

/**
 * Accessible data table. Requires a name; scrolls horizontally inside a container
 * that becomes a focusable, named region only while the table overflows.
 */
export function Table({ density = 'normal', className = '', children, ...tableProps }: TableProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollable = useHorizontalOverflow(scrollRef);
  const regionProps = scrollable
    ? {
        role: 'region',
        tabIndex: 0,
        'aria-label': tableProps['aria-label'],
        'aria-labelledby': tableProps['aria-labelledby'],
      }
    : {};

  return (
    <DensityContext.Provider value={density}>
      <div ref={scrollRef} className={`overflow-x-auto ${className}`} {...regionProps}>
        <table className="w-full whitespace-nowrap text-sm" {...tableProps}>
          {children}
        </table>
      </div>
    </DensityContext.Provider>
  );
}

export function TableHead({ children }: { children: ReactNode }) {
  return (
    <SectionContext.Provider value="head">
      <thead className="border-b border-(--borderColor-default) bg-(--bgColor-muted)">{children}</thead>
    </SectionContext.Provider>
  );
}

export function TableBody({ children }: { children: ReactNode }) {
  return (
    <SectionContext.Provider value="body">
      <tbody className="divide-y divide-(--borderColor-default) text-(--fgColor-muted)">{children}</tbody>
    </SectionContext.Provider>
  );
}

/** Totals rows. */
export function TableFoot({ children }: { children: ReactNode }) {
  return (
    <SectionContext.Provider value="foot">
      <tfoot className="border-t border-(--borderColor-default) bg-(--bgColor-muted) font-semibold text-(--fgColor-default)">
        {children}
      </tfoot>
    </SectionContext.Provider>
  );
}

export function TableRow({ className = '', ...props }: ComponentPropsWithoutRef<'tr'>) {
  const section = useContext(SectionContext);
  const rowClassName = section === 'body' ? 'hover:bg-(--bgColor-muted) transition-colors duration-150' : '';
  return <tr className={`${rowClassName} ${className}`} {...props} />;
}

interface TableHeaderProps extends Omit<ComponentPropsWithoutRef<'th'>, 'scope' | 'align' | 'children'> {
  /** `number` right-aligns the header to match `TableCell kind="number"`. */
  kind?: TableColumnKind;
  /** Makes the header a sort button. Build it with `getColumnSort` from `useSortableTable`. */
  sort?: ColumnSort;
  children: ReactNode;
}

/** Column header: `<th scope="col">`, with `aria-sort` and a real button when sortable. */
export function TableHeader({ kind = 'text', sort, className = '', children, ...props }: TableHeaderProps) {
  const padding = useCellPadding();
  const alignment = kind === 'number' ? 'text-right' : 'text-left';

  if (!sort) {
    return (
      <th scope="col" className={`${padding} ${alignment} ${HEADER_TEXT} ${className}`} {...props}>
        {children}
      </th>
    );
  }

  const active = sort.direction !== null;
  const SortIcon = sort.direction === 'asc' ? TriangleUpIcon : sort.direction === 'desc' ? TriangleDownIcon : ArrowSwitchIcon;

  return (
    <th
      scope="col"
      aria-sort={sort.direction === 'asc' ? 'ascending' : sort.direction === 'desc' ? 'descending' : 'none'}
      className={`p-0 ${active ? 'bg-(--control-transparent-bgColor-selected)' : ''} ${className}`}
      {...props}
    >
      <button
        type="button"
        onClick={sort.onSort}
        className={`group flex w-full items-center gap-2 ${padding} ${HEADER_TEXT} ${
          kind === 'number' ? 'justify-end text-right' : 'justify-start text-left'
        } hover:bg-(--control-transparent-bgColor-hover) hover:text-(--fgColor-default) transition-colors duration-150`}
      >
        {children}
        <SortIcon
          size={16}
          className={`shrink-0 ${active ? '' : 'invisible group-hover:visible group-focus-visible:visible'}`}
        />
      </button>
    </th>
  );
}

type TableRowHeaderProps = Omit<ComponentPropsWithoutRef<'th'>, 'scope' | 'align'>;

/** First cell that names its row (user, model, date): `<th scope="row">`. Supports `rowSpan`. */
export function TableRowHeader({ className = '', ...props }: TableRowHeaderProps) {
  const padding = useCellPadding();
  const weight = useContext(SectionContext) === 'foot' ? 'font-semibold' : 'font-medium';
  return <th scope="row" className={`${padding} text-left ${weight} text-(--fgColor-default) ${className}`} {...props} />;
}

interface TableCellProps extends Omit<ComponentPropsWithoutRef<'td'>, 'align'> {
  /** `number` right-aligns with tabular figures. */
  kind?: TableColumnKind;
}

/** Data cell. Text color is inherited (muted in the body), so a color class here overrides it. */
export function TableCell({ kind = 'text', className = '', ...props }: TableCellProps) {
  const padding = useCellPadding();
  return <td className={`${padding} ${kind === 'number' ? NUMBER_CELL : ''} ${className}`} {...props} />;
}

interface TableEmptyRowProps {
  columnCount: number;
  children: ReactNode;
}

/** Full-width message row for an empty table or a search without matches. */
export function TableEmptyRow({ columnCount, children }: TableEmptyRowProps) {
  return (
    <tr>
      <td colSpan={columnCount} className="whitespace-normal p-8 text-center text-(--fgColor-muted)">
        {children}
      </td>
    </tr>
  );
}

interface TableDetailRowProps {
  columnCount: number;
  /** Target of the disclosure button's `aria-controls`. */
  id?: string;
  children: ReactNode;
}

/**
 * Full-width row without padding for expanded content, such as a nested `Table density="compact"`.
 * The content takes the row's width without widening the outer table, so a wide nested table
 * scrolls in its own keyboard-focusable region.
 */
export function TableDetailRow({ columnCount, id, children }: TableDetailRowProps) {
  return (
    <tr className="bg-(--bgColor-muted)">
      <td id={id} colSpan={columnCount} className="p-0">
        <div className="w-0 min-w-full">{children}</div>
      </td>
    </tr>
  );
}
