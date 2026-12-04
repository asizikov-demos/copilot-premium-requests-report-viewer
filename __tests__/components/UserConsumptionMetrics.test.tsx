import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Bar } from 'recharts';

import { UserConsumptionMetrics } from '../helpers/detailFixtures';
import { normalizeRows } from '../helpers/normalizeRows';

jest.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  BarChart: ({ children, data }: { children: ReactNode; data: unknown }) => (
    <div data-testid="token-trend" data-chart={JSON.stringify(data)}>{children}</div>
  ),
  Bar: jest.fn(() => <div />),
  Legend: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  CartesianGrid: () => <div />,
  Tooltip: () => <div />,
}));

const base = {
  date: '2026-06-30T23:59:59Z', username: 'test-user-one', model: 'test-model-one',
  quantity: '10', unit_type: 'ai-credits',
};
function chart() {
  return JSON.parse(screen.getByTestId('token-trend').getAttribute('data-chart') ?? '[]');
}

describe('UserConsumptionMetrics', () => {
  it('shows ranked model shares without summary cards or combined token totals', () => {
    render(<UserConsumptionMetrics rows={normalizeRows([
      { ...base, input: '1000', output: '0', cache_write: '40', cache_read: '100' },
      { ...base, date: '2026-07-01', model: 'test-model-two', quantity: '30', input: '3000', output: '0', cache_write: '60', cache_read: '300' },
    ])} />);
    expect(screen.queryByText('AI Credits per Active Day')).not.toBeInTheDocument();
    expect(screen.queryByText('Active Days')).not.toBeInTheDocument();
    expect(screen.queryByText('Peak Daily AI Credits')).not.toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Model Consumption Breakdown' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('test-model-two');
    expect(within(rows[0]).getAllByRole('cell').map(cell => cell.textContent)).toEqual([
      '30(75.0%)', `${(3000).toLocaleString()}(75.0%)`, '0', '60(60.0%)', '300(75.0%)',
    ]);
    expect(screen.queryByText(/Total Tokens/)).not.toBeInTheDocument();
  });

  it('filters only the trend, with gaps for missing, partial and unreported dates', () => {
    const rows = normalizeRows([
      { ...base, input: '10', output: '0' },
      { ...base, model: 'test-model-two', input: '20', output: '0' },
      { ...base, date: '2026-06-28', input: '5' },
      { ...base, date: '2026-06-28' },
    ]);
    const { rerender } = render(<UserConsumptionMetrics rows={rows} />);
    expect(chart()).toHaveLength(30);
    expect(chart()[0]).toMatchObject({ date: '2026-06-01', inputTokens: null });
    expect(chart().slice(27, 30)).toEqual([
      { date: '2026-06-28', inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheWriteTokens: null },
      { date: '2026-06-29', inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheWriteTokens: null },
      { date: '2026-06-30', inputTokens: 30, outputTokens: 0, cacheReadTokens: null, cacheWriteTokens: null },
    ]);
    fireEvent.click(screen.getByRole('button', { name: /Trend model/ }));
    fireEvent.click(screen.getByRole('option', { name: 'test-model-two' }));
    expect(chart()[29].inputTokens).toBe(20);
    expect(chart()[27].inputTokens).toBeNull();
    expect(screen.getByRole('table')).toHaveTextContent('test-model-one');
    rerender(<UserConsumptionMetrics rows={rows.filter(row => row.day === '2026-06-28')} />);
    expect(screen.getByRole('button', { name: /Trend model/ })).toHaveTextContent('All models');
    expect(chart()).toHaveLength(30);
    expect(screen.getByText('No complete daily token counts are available for this selection.')).toBeInTheDocument();
  });

  it('marks partial model totals', () => {
    render(<UserConsumptionMetrics rows={normalizeRows([
      { ...base, input: '10' },
      { ...base, quantity: '1' },
    ])} />);
    expect(within(screen.getByRole('table')).getByText('(partial)')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getAllByLabelText('Not reported').length).toBeGreaterThan(0);
  });

  it('shows image token counts separately from the existing stacked token series', () => {
    jest.mocked(Bar).mockClear();
    render(<UserConsumptionMetrics rows={normalizeRows([
      { ...base, input: '100', image_input: '5', image_output: '0' },
      { ...base, model: 'test-model-two', input: '10', image_output: '7' },
    ])} />);

    const table = within(screen.getByRole('table', { name: 'Model Consumption Breakdown' }));
    expect(table.getByRole('columnheader', { name: 'Image Input Tokens' })).toBeInTheDocument();
    expect(table.getByRole('columnheader', { name: 'Image Output Tokens' })).toBeInTheDocument();
    expect(table.getByText('5')).toBeInTheDocument();
    expect(table.getAllByLabelText('Not reported').length).toBeGreaterThan(0);
    expect(chart()[29]).toMatchObject({ inputTokens: 110, imageInputTokens: null, imageOutputTokens: 7 });
    const imageBars = jest.mocked(Bar).mock.calls
      .map(([props]) => props)
      .filter(({ dataKey }) => dataKey === 'imageInputTokens' || dataKey === 'imageOutputTokens');
    expect(imageBars).toHaveLength(2);
    expect(imageBars.every(({ stackId }) => stackId === undefined)).toBe(true);
  });

  it('displays zero reported tokens alongside AI-credit usage', () => {
    const { container, rerender } = render(<UserConsumptionMetrics rows={normalizeRows([
      { ...base },
    ])} />);
    expect(container).not.toBeEmptyDOMElement();
    rerender(<UserConsumptionMetrics rows={normalizeRows([
      { ...base, input: '0' },
    ])} />);
    expect(screen.getByText('Token Usage Over Time')).toBeInTheDocument();
    expect(screen.queryByText('AI Credits per Active Day')).not.toBeInTheDocument();
    expect(chart()[29].inputTokens).toBe(0);
    expect(screen.getByRole('table')).not.toHaveTextContent('NaN');
    expect(screen.getByRole('table')).not.toHaveTextContent('Infinity');
  });

  it('stacks token types throughout the report month and hides failed tokens while keeping credit metrics', () => {
    jest.mocked(Bar).mockClear();
    const rows = normalizeRows([
      { ...base, date: '2026-06-30', input: '1' },
      { ...base, date: '2026-06-01', input: '2' },
    ]);
    const { rerender } = render(<UserConsumptionMetrics rows={rows} />);
    expect(chart()).toHaveLength(30);
    expect(chart()[29]).toMatchObject({ date: '2026-06-30', inputTokens: 1 });
    expect(chart()[0]).toMatchObject({ date: '2026-06-01', inputTokens: 2 });
    expect(chart().filter((point: { date: string }) => point.date.startsWith('2026-07'))).toEqual([]);
    expect(chart().filter((point: { inputTokens: number | null }) => point.inputTokens !== null)).toHaveLength(2);
    const bars = jest.mocked(Bar).mock.calls.map(([props]) => props);
    expect(bars.map(({ dataKey, name, stackId }) => ({ dataKey, name, stackId }))).toEqual([
      { dataKey: 'inputTokens', name: 'Input Tokens', stackId: 'tokens' },
      { dataKey: 'outputTokens', name: 'Output Tokens', stackId: 'tokens' },
      { dataKey: 'cacheWriteTokens', name: 'Cache Write Tokens', stackId: 'tokens' },
      { dataKey: 'cacheReadTokens', name: 'Cache Read Tokens', stackId: 'tokens' },
    ]);
    rerender(<UserConsumptionMetrics rows={rows} tokensAvailable={false} />);
    expect(screen.queryByText('Token Usage Over Time')).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Input Tokens' })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'AI Credits' })).toBeInTheDocument();
  });
});
