import { useState } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  Table,
  TableBody,
  TableCell,
  TableDetailRow,
  TableEmptyRow,
  TableFoot,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from '@/components/primitives/Table';
import { useSortableTable, type ColumnSort } from '@/hooks/useSortableTable';

interface ModelRow {
  model: string;
  credits: number;
}

const modelRows: ModelRow[] = [
  { model: 'test-model-b', credits: 5 },
  { model: 'test-model-a', credits: 20 },
  { model: 'test-model-c', credits: 10 },
];

function SortableModels({ rows }: { rows: ModelRow[] }) {
  const { sortedData, getColumnSort } = useSortableTable<ModelRow, keyof ModelRow>({
    data: rows,
    columns: ['model', 'credits'],
    getSortableValue: (row, column) => row[column],
  });

  return (
    <Table aria-label="Models">
      <TableHead>
        <TableRow>
          <TableHeader sort={getColumnSort('model')}>Model</TableHeader>
          <TableHeader kind="number" sort={getColumnSort('credits')}>AI Credits</TableHeader>
        </TableRow>
      </TableHead>
      <TableBody>
        {sortedData.map(row => (
          <TableRow key={row.model}>
            <TableRowHeader>{row.model}</TableRowHeader>
            <TableCell kind="number">{row.credits}</TableCell>
          </TableRow>
        ))}
        {sortedData.length === 0 && <TableEmptyRow columnCount={2}>No models in this report.</TableEmptyRow>}
      </TableBody>
      <TableFoot>
        <TableRow>
          <TableRowHeader>Total</TableRowHeader>
          <TableCell kind="number">{rows.reduce((sum, row) => sum + row.credits, 0)}</TableCell>
        </TableRow>
      </TableFoot>
    </Table>
  );
}

const rowHeaderNames = () => screen.getAllByRole('rowheader').map(cell => cell.textContent);

describe('Table', () => {
  it('names the table and scopes column and row headers', () => {
    render(<SortableModels rows={modelRows} />);

    const table = screen.getByRole('table', { name: 'Models' });
    expect(within(table).getByRole('columnheader', { name: 'Model' })).toHaveAttribute('scope', 'col');
    expect(within(table).getByRole('columnheader', { name: 'AI Credits' })).toHaveAttribute('scope', 'col');
    expect(within(table).getByRole('rowheader', { name: 'test-model-a' })).toHaveAttribute('scope', 'row');
    expect(within(table).getByRole('rowheader', { name: 'Total' })).toHaveAttribute('scope', 'row');
    expect(within(table).getByRole('cell', { name: '35' })).toBeInTheDocument();
  });

  it('names the table from a heading with aria-labelledby', () => {
    render(
      <>
        <h3 id="test-heading">Agent Users</h3>
        <Table aria-labelledby="test-heading">
          <TableHead><TableRow><TableHeader>User</TableHeader></TableRow></TableHead>
          <TableBody><TableEmptyRow columnCount={1}>No users.</TableEmptyRow></TableBody>
        </Table>
      </>
    );

    expect(screen.getByRole('table', { name: 'Agent Users' })).toBeInTheDocument();
  });

  it('sorts from the keyboard and reports the sort state on the header', async () => {
    const user = userEvent.setup();
    render(<SortableModels rows={modelRows} />);
    const modelHeader = screen.getByRole('columnheader', { name: 'Model' });
    const creditsHeader = screen.getByRole('columnheader', { name: 'AI Credits' });

    expect(modelHeader).toHaveAttribute('aria-sort', 'none');
    expect(rowHeaderNames()).toEqual(['test-model-b', 'test-model-a', 'test-model-c', 'Total']);

    await user.tab();
    await user.tab();
    expect(within(creditsHeader).getByRole('button', { name: 'AI Credits' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(creditsHeader).toHaveAttribute('aria-sort', 'descending');
    expect(rowHeaderNames()).toEqual(['test-model-a', 'test-model-c', 'test-model-b', 'Total']);

    await user.keyboard(' ');
    expect(creditsHeader).toHaveAttribute('aria-sort', 'ascending');
    expect(modelHeader).toHaveAttribute('aria-sort', 'none');
    expect(rowHeaderNames()).toEqual(['test-model-b', 'test-model-c', 'test-model-a', 'Total']);
  });

  it.each([
    [null, 'none', 'arrow-switch'],
    ['desc', 'descending', 'triangle-down'],
    ['asc', 'ascending', 'triangle-up'],
  ] satisfies [ColumnSort['direction'], string, string][])(
    'exposes a sort button and a decorative icon for direction %s',
    async (direction, ariaSort, iconName) => {
      const user = userEvent.setup();
      const onSort = jest.fn();
      render(
        <Table aria-label="Models">
          <TableHead>
            <TableRow><TableHeader sort={{ direction, onSort }}>Model</TableHeader></TableRow>
          </TableHead>
        </Table>
      );

      const header = screen.getByRole('columnheader', { name: 'Model' });
      expect(header).toHaveAttribute('aria-sort', ariaSort);
      const button = within(header).getByRole('button', { name: 'Model' });
      expect(button).toHaveAttribute('type', 'button');
      await user.click(button);
      expect(onSort).toHaveBeenCalledTimes(1);

      const decorativeIcon = button.querySelector('svg');
      expect(decorativeIcon).toHaveAttribute('aria-hidden', 'true');
      expect(decorativeIcon).toHaveClass(`octicon-${iconName}`);
      expect(decorativeIcon).toHaveAttribute('width', '16');
      expect(decorativeIcon).toHaveAttribute('height', '16');
    }
  );

  it('spans the empty state across every column', () => {
    render(<SortableModels rows={[]} />);

    const emptyCell = screen.getByRole('cell', { name: 'No models in this report.' });
    expect(emptyCell).toHaveAttribute('colspan', '2');
  });

  it('expands a row into a full-width cell holding a named nested table', async () => {
    const user = userEvent.setup();

    function ExpandableDays() {
      const [expanded, setExpanded] = useState(false);
      return (
        <Table aria-label="Daily consumption">
          <TableHead>
            <TableRow>
              <TableHeader>Date</TableHeader>
              <TableHeader kind="number">AI Credits</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            <TableRow>
              <TableRowHeader>
                <button type="button" aria-expanded={expanded} aria-controls="test-day-details" onClick={() => setExpanded(!expanded)}>
                  Oct 1, 2025
                </button>
              </TableRowHeader>
              <TableCell kind="number">12</TableCell>
            </TableRow>
            {expanded && (
              <TableDetailRow columnCount={2} id="test-day-details">
                <Table aria-label="Models on Oct 1, 2025" density="compact">
                  <TableBody>
                    <TableRow>
                      <TableRowHeader>test-model-a</TableRowHeader>
                      <TableCell kind="number">12</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableDetailRow>
            )}
          </TableBody>
        </Table>
      );
    }

    render(<ExpandableDays />);
    await user.click(screen.getByRole('button', { name: 'Oct 1, 2025' }));

    const details = document.getElementById('test-day-details')!;
    expect(screen.getByRole('button', { name: 'Oct 1, 2025' })).toHaveAttribute('aria-expanded', 'true');
    expect(details).toHaveRole('cell');
    expect(details).toHaveAttribute('colspan', '2');
    const nested = within(details).getByRole('table', { name: 'Models on Oct 1, 2025' });
    expect(within(nested).getByRole('rowheader', { name: 'test-model-a' })).toHaveAttribute('scope', 'row');
  });

  describe('horizontal scrolling', () => {
    let resize: () => void = () => {};
    const originalResizeObserver = globalThis.ResizeObserver;

    beforeEach(() => {
      globalThis.ResizeObserver = class {
        constructor(callback: () => void) { resize = callback; }
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver;
    });

    afterEach(() => {
      globalThis.ResizeObserver = originalResizeObserver;
    });

    function setWidths(element: HTMLElement, scrollWidth: number, clientWidth: number) {
      Object.defineProperty(element, 'scrollWidth', { configurable: true, value: scrollWidth });
      Object.defineProperty(element, 'clientWidth', { configurable: true, value: clientWidth });
    }

    it('adds a named, focusable scroll region only while the table overflows', async () => {
      const user = userEvent.setup();
      render(<SortableModels rows={modelRows} />);
      const container = screen.getByRole('table').parentElement!;

      setWidths(container, 400, 400);
      act(() => resize());
      expect(screen.queryByRole('region')).not.toBeInTheDocument();

      setWidths(container, 800, 400);
      act(() => resize());
      const region = screen.getByRole('region', { name: 'Models' });
      await user.tab();
      expect(region).toHaveFocus();
    });
  });
});
