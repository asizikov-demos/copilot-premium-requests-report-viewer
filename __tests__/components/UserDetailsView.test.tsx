import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Papa from 'papaparse';

import { UserDetailsView } from '../helpers/detailFixtures';
import { PRICING } from '@/constants/pricing';
import { UserDetailsContent } from '@/components/UserDetailsView';
import { AnalysisContext } from '@/context/AnalysisContext';
import type { CSVData } from '@/types/csv';
import type { NormalizedRow } from '@/utils/ingestion';
import { selectUserDetails, type DetailPagesArtifacts } from '@/utils/ingestion/DetailPagesAggregator';
import { normalizeRows } from '../helpers/normalizeRows';

import { ingestRows } from '../helpers/aggregateRows';
import { makeDailyBucketsArtifacts, makeUsageArtifacts } from '../helpers/makeArtifacts';
import { makeUsageRow } from '../helpers/testUtils';

jest.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div data-testid="chart-container">{children}</div>,
  ComposedChart: ({ children, data }: { children: React.ReactNode; data?: unknown }) => (
    <div data-testid="composed-chart" data-chart={JSON.stringify(data)}>
      {children}
    </div>
  ),
  BarChart: ({ children, data }: { children: React.ReactNode; data?: unknown }) => (
    <div data-testid="bar-chart" data-chart={JSON.stringify(data)}>
      {children}
    </div>
  ),
  Bar: ({ dataKey }: { dataKey?: string }) => <div data-testid="bar" data-key={dataKey} />,
  Line: () => <div data-testid="line" />,
  LineChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Legend: () => <div />,
  XAxis: () => <div data-testid="x-axis" />,
  YAxis: ({ domain }: { domain?: unknown }) => <div data-testid="y-axis" data-domain={JSON.stringify(domain)} />,
  CartesianGrid: () => <div data-testid="cartesian-grid" />,
  Tooltip: () => <div data-testid="tooltip" />,
  ReferenceLine: ({ y, label }: { y?: number | string; label?: { value?: string } }) => (
    <div data-testid="reference-line" data-y={String(y ?? '')}>
      {label?.value}
    </div>
  ),
}));

describe('UserDetailsView', () => {
  const mockOnBack = jest.fn();

  it('formats large AI Credits quantities in user detail tables', () => {
    const rows = [makeUsageRow({
      day: '2026-06-01',
      model: 'test-model-one',
      quantity: 12345.6,
      costCenter: 'test-cost-center-one',
      grossAmount: 123.46,
      discountAmount: 0,
      netAmount: 123.46,
    })];
    render(<UserDetailsView user="test-user-one" rows={rows} userQuotaValue="unknown" onBack={mockOnBack} />);

    for (const name of ['Cost per Cost Center', 'Cost per Product', 'Daily Model Usage Breakdown']) {
      expect(within(screen.getByRole('table', { name })).getByRole('cell', { name: '12,345.60' })).toBeInTheDocument();
    }
  });

  it('charts only the selected user reported daily USD consumption throughout the report month', () => {
    const rows = [
      makeUsageRow({
        day: '2026-06-01T00:00:00Z'.slice(0, 10),
        discountAmount: 0,
        netAmount: 2,
      }),
      makeUsageRow({
        day: '2026-06-30T23:59:59Z'.slice(0, 10),
        discountAmount: 1.25,
        netAmount: 0.5,
      }),
      makeUsageRow({
        day: '2026-06-30T12:00:00Z'.slice(0, 10),
        model: 'test-model-two',
        product: 'spark',
        costCenter: 'test-cost-center-two',
        discountAmount: 2,
        netAmount: 1,
      }),
      makeUsageRow({
        day: '2026-06-30T00:00:00Z'.slice(0, 10),
        user: 'test-user-two',
        discountAmount: 100,
        netAmount: 50,
      }),
      makeUsageRow({
        day: '2026-06-15T00:00:00Z'.slice(0, 10),
        user: 'test-user-two',
        inputTokens: 100,
      }),
    ];
    const { rerender } = render(
      <UserDetailsView user="test-user-one" rows={rows} userQuotaValue="unknown" onBack={mockOnBack} />
    );

    const region = screen.getByRole('region', { name: 'Daily Consumption' });
    expect(within(region).getByText('Included and additional usage by day in USD')).toBeInTheDocument();
    const modelUsageTitle = screen.getByRole('heading', { name: 'Daily Model Usage' });
    expect(modelUsageTitle.parentElement).toHaveClass('border-b');
    expect(JSON.parse(within(region).getByTestId('bar-chart').getAttribute('data-chart')!)).toEqual([
      ...Array.from({ length: 30 }, (_, index) => ({
        date: `2026-06-${String(index + 1).padStart(2, '0')}`,
        included: index === 29 ? 3.25 : 0,
        additional: index === 29 ? 1.5 : index === 0 ? 2 : 0,
      })),
    ]);

    rerender(
      <UserDetailsView user="test-user-two" rows={rows} userQuotaValue="unknown" onBack={mockOnBack} />
    );
    const secondUserData = JSON.parse(within(screen.getByRole('region', { name: 'Daily Consumption' })).getByTestId('bar-chart').getAttribute('data-chart')!);
    expect(secondUserData).toHaveLength(30);
    expect(secondUserData[0]).toEqual({ date: '2026-06-01', included: 0, additional: 0 });
    expect(secondUserData[29]).toEqual({ date: '2026-06-30', included: 100, additional: 50 });
    expect(secondUserData.filter((day: { included: number; additional: number }) => day.included !== 0 || day.additional !== 0)).toEqual([
      { date: '2026-06-30', included: 100, additional: 50 },
    ]);
  });

  it('retains zero and optional daily USD amounts without estimating costs from credits', () => {
    render(
      <UserDetailsView user="test-user-one" rows={[
        makeUsageRow({ discountAmount: 0, netAmount: 0 }),
        makeUsageRow({ day: '2025-06-02T00:00:00Z'.slice(0, 10), discountAmount: 1 }),
        makeUsageRow({ day: '2025-06-03T00:00:00Z'.slice(0, 10), netAmount: 2 }),
        makeUsageRow({ day: '2025-06-04T00:00:00Z'.slice(0, 10), grossAmount: 100, quantity: 100 }),
      ]} userQuotaValue="unknown" onBack={mockOnBack} />
    );

    expect(JSON.parse(screen.getByTestId('bar-chart').getAttribute('data-chart')!)).toEqual(
      Array.from({ length: 30 }, (_, index) => ({
        date: `2025-06-${String(index + 1).padStart(2, '0')}`,
        included: index === 1 ? 1 : 0,
        additional: index === 2 ? 2 : 0,
      }))
    );
  });

  it.each([
    { rows: [] },
    { rows: [makeUsageRow({ inputTokens: 100 })] },
    { rows: [makeUsageRow({ grossAmount: 100 })] },
    { rows: [makeUsageRow({ user: 'test-user-two', discountAmount: 1, netAmount: 2 })] },
  ])('omits daily USD consumption when the selected user has no reported daily amounts (%#)', ({ rows }) => {
    render(
      <UserDetailsView user="test-user-one" rows={rows} userQuotaValue="unknown" onBack={mockOnBack} />
    );

    expect(screen.queryByRole('region', { name: 'Daily Consumption' })).not.toBeInTheDocument();
  });

  it('renders token-only daily rows without monetary columns and preserves cost centers', () => {
    const base = {
      date: '2026-06-30', username: 'test-user-one', model: 'test-model-one', quantity: '1', unit_type: 'ai-credits',
    };
    const rows = normalizeRows([
      { ...base, input: '0', cost_center_name: 'test-cost-center-one' },
      { ...base, input: '10', cache_write: '2', cost_center_name: 'test-cost-center-two' },
    ]);
    const { rerender } = render(
      <UserDetailsView user="test-user-one" rows={rows} userQuotaValue="unknown" onBack={mockOnBack} />
    );
    const table = screen.getByRole('table', { name: 'Daily Model Usage Breakdown' });
    expect(within(table).getAllByRole('columnheader').map(header => header.textContent)).toEqual([
      'Date', 'Model', 'Cost Center', 'AI Credits', 'Cache Success Rate',
    ]);
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getByRole('rowheader', { name: '2026-06-30' })).toHaveAttribute('rowspan', '2');
    expect(within(table).getByText('test-cost-center-one')).toBeInTheDocument();
    expect(within(table).getByText('test-cost-center-two')).toBeInTheDocument();
    expect(within(table).getAllByRole('cell', { name: 'Not reported' })).toHaveLength(2);
    expect(table).not.toHaveTextContent('$');
    expect(screen.queryByRole('table', { name: 'Cost per Cost Center' })).not.toBeInTheDocument();

    rerender(
      <UserDetailsView user="test-user-one" rows={normalizeRows([base])} userQuotaValue="unknown" onBack={mockOnBack} />
    );
    expect(screen.queryByRole('table', { name: 'Daily Model Usage Breakdown' })).not.toBeInTheDocument();
  });

  it('shows the selected user token volume by type without estimating token costs', () => {
    const base = {
      date: '2026-06-30', username: 'test-user-one', model: 'test-model-one', quantity: '1', unit_type: 'ai-credits',
    };
    render(
      <UserDetailsView
        user="test-user-one"
        rows={normalizeRows([
          { ...base, input: '1000', cache_read: '300', cache_write: '200', output: '500' },
        ])}
        userQuotaValue="unknown"
        onBack={mockOnBack}
      />
    );

    const card = screen.getByRole('region', { name: 'Token usage by type' });
    expect(within(card).getByText('Input')).toBeInTheDocument();
    expect(within(card).getByText('Cache Read')).toBeInTheDocument();
    expect(within(card).getByText('Cache Write')).toBeInTheDocument();
    expect(within(card).getByText('Output')).toBeInTheDocument();
    expect(within(card).getByText('1,000')).toBeInTheDocument();
    expect(within(card).getByText('300')).toBeInTheDocument();
    expect(within(card).getByText('200')).toBeInTheDocument();
    expect(within(card).getByText('500')).toBeInTheDocument();
    expect(within(card).getByRole('img')).toHaveAttribute(
      'aria-label',
      'Token volume distribution across 2,000 reported tokens'
    );
    expect(within(card).queryByText(/^Image/)).not.toBeInTheDocument();
    expect(card).not.toHaveTextContent('$');
  });

  it.each([
    ['access', PRICING.ACCESS_AI_CREDIT_QUOTA, false],
    ['business', PRICING.BUSINESS_AI_CREDIT_QUOTA, true],
  ])('shows included credit columns for %s users: %s', (_plan, quota, expected) => {
    const rows = normalizeRows([{
      date: '2026-06-30', username: 'test-user-one', product: 'copilot', sku: 'copilot_ai_credit',
      model: 'test-model-one', quantity: '10', unit_type: 'ai-credits',
      applied_cost_per_quantity: '0.01', gross_amount: '0.1', discount_amount: '0.1', net_amount: '0',
      total_monthly_quota: String(quota), cost_center_name: 'test-cost-center-one',
    }]);
    render(
      <UserDetailsView user="test-user-one" rows={rows} userQuotaValue={quota} onBack={mockOnBack} />
    );

    expect(screen.getAllByRole('columnheader', { name: 'Gross Amount' }).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole('columnheader', { name: /^Included credits$/i }).length > 0).toBe(expected);
    const consumption = screen.getByRole('region', { name: 'Daily Consumption' });
    expect(within(consumption).queryAllByTestId('bar').some(bar => bar.dataset.key === 'included')).toBe(expected);
    expect(screen.queryByText('Included consumption') !== null).toBe(expected);
    expect(screen.queryByText(/of which additional consumption/) !== null).toBe(expected);
    expect(screen.queryByText('Consumed') !== null).toBe(!expected);
  });

  const tokenLegend = (card: HTMLElement) =>
    within(card).getByRole('img').nextElementSibling!.textContent;

  it('labels access users and includes image tokens in the token distribution', () => {
    const rows = normalizeRows([{
      date: '2026-06-30', username: 'test-user-one', model: 'test-model-one',
      quantity: '1', unit_type: 'ai-credits', total_monthly_quota: '0',
      input: '100', output: '20', cache_read: '10', cache_write: '5',
      image_input: '7', image_output: '3',
    }, {
      date: '2026-06-30', username: 'test-user-one', model: 'test-model-two',
      quantity: '1', unit_type: 'ai-credits', total_monthly_quota: '0', input: '50',
    }]);
    render(
      <UserDetailsView user="test-user-one" rows={rows}
        userQuotaValue={PRICING.ACCESS_AI_CREDIT_QUOTA} onBack={mockOnBack} />
    );

    expect(screen.getByText('Copilot access')).toBeInTheDocument();
    const card = screen.getByRole('region', { name: 'Token usage by type' });
    expect(tokenLegend(card)).toBe('Input150Image Input7Cache Read10Cache Write5Output20Image Output3');
    expect(within(card).getByRole('img')).toHaveAttribute(
      'aria-label', 'Token volume distribution across 195 reported tokens'
    );
    expect(card).not.toHaveTextContent(/partial|overlap/);
  });

  it('shows a reported zero image count and hides an unreported image type', () => {
    const rows = normalizeRows([{
      date: '2026-06-30', username: 'test-user-one', model: 'test-model-one',
      quantity: '1', unit_type: 'ai-credits', input: '100', output: '20', cache_read: '10', cache_write: '5',
      image_input: '', image_output: '0',
    }]);
    render(<UserDetailsView user="test-user-one" rows={rows} userQuotaValue="unknown" onBack={mockOnBack} />);

    const card = screen.getByRole('region', { name: 'Token usage by type' });
    expect(tokenLegend(card)).toBe('Input100Cache Read10Cache Write5Output20Image Output0');
    expect(within(card).getByRole('img')).toHaveAttribute(
      'aria-label', 'Token volume distribution across 135 reported tokens'
    );
  });

  it('includes image tokens from a report in the exported column order', () => {
    const csv = [
      '"date","username","user_id","product","sku","model","quantity","unit_type","applied_cost_per_quantity",'
        + '"gross_amount","discount_amount","net_amount","total_monthly_quota","organization","app_client_id",'
        + '"repository","cost_center_name","aic_quantity","aic_gross_amount","input","output","image_input",'
        + '"image_output","cache_read","cache_write"',
      '"2026-12-02","test-user-one","1001","copilot","copilot_ai_credit","Image generation model","12","ai-credits",'
        + '"0.01","0.12","0.12","0","1900","test-org-one","","","test-cost-center-one","12","0.12","400","0","1200",'
        + '"4200","0","0"',
      '"2026-12-03","test-user-one","1001","copilot","copilot_ai_credit","test-model-one","30","ai-credits","0.01",'
        + '"0.3","0.3","0","1900","test-org-one","","","test-cost-center-one","30","0.3","5000","1500","","","9000","800"',
    ].join('\n');
    const parsed = Papa.parse<CSVData>(csv, { header: true, skipEmptyLines: true });
    const result = ingestRows(normalizeRows(parsed.data));
    const data = selectUserDetails(result.outputs.detailPages as DetailPagesArtifacts, 'user_id:1001');
    render(
      <UserDetailsContent user="test-user-one" userKey="user_id:1001" userQuotaValue="unknown"
        onBack={mockOnBack} data={data} reportMonth="2026-12" />
    );

    expect(parsed.errors).toEqual([]);
    const card = screen.getByRole('region', { name: 'Token usage by type' });
    expect(tokenLegend(card)).toBe(
      'Input5,400Image Input1,200Cache Read9,000Cache Write800Output1,500Image Output4,200'
    );
    expect(within(card).getByRole('img')).toHaveAttribute(
      'aria-label', 'Token volume distribution across 22,100 reported tokens'
    );
    expect(card).not.toHaveTextContent('partial');
  });

  it('groups cache success rates by UTC date and model across cost centers', () => {
    const base = {
      date: '2026-06-30T23:59:59Z',
      username: 'test-user-one',
      model: 'test-model-one',
      quantity: '1',
      unit_type: 'ai-credits',
      gross_amount: '1',
      cost_center_name: 'test-cost-center-one',
    };
    const rows = normalizeRows([
      { ...base, input: '1000', output: '0', cache_read: '20', cache_write: '5' },
      { ...base, input: '250', cache_read: '30', cache_write: '50' },
      { ...base, cost_center_name: 'test-cost-center-two', input: '9', output: '0' },
      { ...base, date: '2026-07-01', input: '7' },
      { ...base, model: 'test-model-two' },
      { ...base, username: 'test-user-two', input: '9999' },
    ]);
    const { rerender } = render(
      <UserDetailsView user="test-user-one" rows={rows} userQuotaValue="unknown" onBack={mockOnBack} />
    );
    const table = screen.getByRole('table', { name: 'Daily Model Usage Breakdown' });
    const headings = screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent);
    expect(headings.slice(headings.indexOf('Daily Model Usage'))).toEqual([
      'Daily Model Usage',
      'Token Usage Over Time',
      'Model Consumption Breakdown',
      'Daily Model Usage Breakdown',
    ]);
    expect(within(table).getAllByRole('columnheader').map(header => header.textContent)).toEqual([
      'Date', 'Model', 'Cost Center', 'AI Credits', 'Cache Success Rate',
      'Gross Amount', 'Included credits', 'Additional usage',
    ]);
    const tableRows = within(table).getAllByRole('row').slice(1);
    const cells = (row: HTMLElement) => within(row).getAllByRole('cell').map(cell => cell.textContent);
    expect(within(tableRows[0]).getByRole('rowheader', { name: '2026-06-30' })).toBeInTheDocument();
    expect(cells(tableRows[0]).slice(0, 4)).toEqual([
      '- test-model-one', 'test-cost-center-one', '2.00', '3.7%(partial)',
    ]);
    expect(within(tableRows[0]).getByText('(partial)')).toHaveAttribute(
      'title', '2 of 3 rows reported input, cache read, and cache write tokens'
    );
    expect(cells(tableRows[1]).slice(0, 4)).toEqual([
      '- test-model-one', 'test-cost-center-two', '1.00', '3.7%(partial)',
    ]);
    expect(within(tableRows[2]).getAllByLabelText('Not reported')).toHaveLength(1);
    expect(within(tableRows[3]).getByRole('rowheader', { name: '2026-07-01' })).toBeInTheDocument();
    expect(table).not.toHaveTextContent('9,999');
    expect(within(table).queryByRole('columnheader', { name: /Input Tokens|Output Tokens|Cache (Read|Write) Tokens/ })).not.toBeInTheDocument();

    rerender(
      <UserDetailsView user="test-user-one" rows={rows.filter(row => row.day.slice(0, 7) === '2026-07')} userQuotaValue="unknown" onBack={mockOnBack} />
    );
    const filteredTable = screen.getByRole('table', { name: 'Daily Model Usage Breakdown' });
    expect(filteredTable).not.toHaveTextContent('2026-06-30');
    expect(within(filteredTable).getAllByRole('row')).toHaveLength(2);
    expect(within(filteredTable).getByRole('cell', { name: 'Not reported' })).toBeInTheDocument();
  });

  it('shows cache success rate instead of token columns and hides it for legacy user rows', () => {
    const base = {
      date: '2026-06-30', username: 'test-user-one', model: 'test-model-one', quantity: '1', unit_type: 'ai-credits', gross_amount: '0',
    };
    const { rerender } = render(
      <UserDetailsView user="test-user-one" rows={normalizeRows([
        { ...base, input: '0', output: '0', cache_read: '0', cache_write: '0' },
      ])} userQuotaValue="unknown" onBack={mockOnBack} />
    );
    const table = screen.getByRole('table', { name: 'Daily Model Usage Breakdown' });
    expect(within(table).getByRole('columnheader', { name: 'Cache Success Rate' })).toBeInTheDocument();
    expect(within(table).queryByRole('columnheader', { name: /Input Tokens|Output Tokens|Cache (Read|Write) Tokens/ })).not.toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: 'Not reported' })).toBeInTheDocument();
    rerender(
      <UserDetailsView user="test-user-one" rows={normalizeRows([
        base, { ...base, username: 'test-user-two', input: '10' },
      ])} userQuotaValue="unknown" onBack={mockOnBack} />
    );
    expect(screen.queryByRole('columnheader', { name: 'Cache Success Rate' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Partial totals/)).not.toBeInTheDocument();
  });

  const createMockNormalizedRow = (quotaValues: Array<number | 'unknown'>): NormalizedRow[] => {
    return quotaValues.map((quotaValue, index) =>
      makeUsageRow({
        day: `2025-06-${10 + index}T10:00:00Z`.slice(0, 10),
        model: 'gpt-4',
        quantity: 1,
        quotaValue,
        unitType: undefined,
        usageUnit: undefined,
        organization: 'test-org-one',
        costCenter: 'test-cost-center-one',
      })
    );
  };

  beforeEach(() => {
    mockOnBack.mockClear();
    Object.assign(navigator, {
      clipboard: {
        writeText: jest.fn(),
      },
    });
  });

  it.each([PRICING.BUSINESS_AI_CREDIT_QUOTA, PRICING.ENTERPRISE_AI_CREDIT_QUOTA, 'unknown'] as const)(
    'shows only daily model bars for quota %s',
    (quotaValue) => {
      const rows = createMockNormalizedRow([quotaValue]);
      const contextValue = {
        usageArtifacts: makeUsageArtifacts([{
          user: 'test-user-one',
          totalCredits: 1,
          modelBreakdown: { 'gpt-4': 1 },
        }]),
        dailyBucketsArtifacts: makeDailyBucketsArtifacts([{
          date: '2025-06-10',
          user: 'test-user-one',
          model: 'gpt-4',
          used: 1,
        }]),
      } as React.ContextType<typeof AnalysisContext>;

      render(
        <AnalysisContext.Provider value={contextValue}>
          <UserDetailsView
            user="test-user-one"
            rows={rows}
            userQuotaValue={quotaValue}
            onBack={mockOnBack}
          />
        </AnalysisContext.Provider>
      );

      const chart = screen.getByTestId('composed-chart');
      expect(within(chart).queryByTestId('reference-line')).not.toBeInTheDocument();
      expect(within(chart).queryByTestId('line')).not.toBeInTheDocument();
      expect(within(chart).getByTestId('bar')).toBeInTheDocument();
      expect(within(chart).getByTestId('y-axis')).toHaveAttribute('data-domain', '[0,"dataMax"]');
      expect(screen.queryByText(/Red line: quota|quota limit|Black line: cumulative/)).not.toBeInTheDocument();
    }
  );

  it('renders github-style breadcrumbs and navigates back', async () => {
    render(
      <UserDetailsView
        user="test-user-one"
        rows={createMockNormalizedRow([PRICING.BUSINESS_AI_CREDIT_QUOTA])}
        userQuotaValue={PRICING.BUSINESS_AI_CREDIT_QUOTA}
        onBack={mockOnBack}
      />
    );

    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'users' }));
    expect(mockOnBack).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(screen.getAllByText('test-user-one').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Copilot Business/)).toBeInTheDocument();
      expect(screen.getByText('Included consumption')).toBeInTheDocument();
      expect(screen.getByText('Additional consumption')).toBeInTheDocument();
      expect(screen.getByText('Total consumption')).toBeInTheDocument();
      expect(screen.getByText('Days active')).toBeInTheDocument();
      expect(screen.getByText('Cloud agent')).toBeInTheDocument();
      expect(screen.getByText('Code review agent')).toBeInTheDocument();
    });
  });

  it('renders unknown quota details', async () => {
    render(
      <UserDetailsView
        user="test-user-one"
        rows={createMockNormalizedRow(['unknown'])}
        userQuotaValue="unknown"
        onBack={mockOnBack}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/Unknown/)).toBeInTheDocument();
      expect(screen.getByText('Consumed')).toBeInTheDocument();
      expect(screen.queryByText('Included consumption')).not.toBeInTheDocument();
    });
  });

  it('lists every organization and cost center found in the user rows', () => {
    const rows = createMockNormalizedRow([PRICING.BUSINESS_AI_CREDIT_QUOTA, PRICING.BUSINESS_AI_CREDIT_QUOTA]).map((row, index) => ({
      ...row,
      user: 'test-user-one',
      organization: index % 2 === 0 ? 'test-org-one' : 'test-org-two',
      costCenter: 'test-cost-center-one',
    }));

    render(
      <UserDetailsView
        user="test-user-one"
        rows={rows}
        userQuotaValue={PRICING.BUSINESS_AI_CREDIT_QUOTA}
        onBack={mockOnBack}
      />
    );

    expect(screen.getByText('test-org-one, test-org-two')).toBeInTheDocument();
    expect(screen.getAllByText(/test-cost-center-one/).length).toBeGreaterThanOrEqual(1);
  });

  it('falls back to the filtered user aggregate for organization and cost center metadata', () => {
    const rows = createMockNormalizedRow([PRICING.BUSINESS_AI_CREDIT_QUOTA]).map((row) => ({
      ...row,
      user: 'test-user-one',
      organization: undefined,
      costCenter: undefined,
    }));

    render(
      <UserDetailsView
        user="test-user-one"
        rows={rows}
        userQuotaValue={PRICING.BUSINESS_AI_CREDIT_QUOTA}
        userAggregate={{
          user: 'test-user-one',
          totalCredits: 1,
          modelBreakdown: { 'test-model-one': 1 },
          organization: 'test-org-artifact',
          costCenter: 'test-cost-center-artifact',
        }}
        onBack={mockOnBack}
      />
    );

    expect(screen.getByText(/test-org-artifact/)).toBeInTheDocument();
    expect(screen.getByText(/test-cost-center-artifact/)).toBeInTheDocument();
  });

  it('does not use full-upload metadata when the filtered user is absent', () => {
    const contextValue = {
      usageArtifacts: makeUsageArtifacts([
        {
          user: 'test-user-one',
          totalCredits: 50,
          organization: 'test-org-full-upload',
          costCenter: 'test-cost-center-full-upload',
        },
      ]),
    } as React.ContextType<typeof AnalysisContext>;

    render(
      <AnalysisContext.Provider value={contextValue}>
        <UserDetailsView
          user="test-user-one"
          rows={[]}
          userQuotaValue={PRICING.BUSINESS_AI_CREDIT_QUOTA}
          userAggregate={null}
          onBack={mockOnBack}
        />
      </AnalysisContext.Provider>
    );

    expect(screen.queryByText(/test-org-full-upload/)).not.toBeInTheDocument();
    expect(screen.queryByText(/test-cost-center-full-upload/)).not.toBeInTheDocument();
    expect(screen.getByText('Copilot Business')).toBeInTheDocument();
  });

  it.each([
    { product: 'spark', label: 'Spark', sku: 'copilot_ai_credit', model: 'Claude Sonnet 4.5', quantity: 4, amount: 0.16 },
    { product: 'code_quality', label: 'Code Quality', sku: 'code_quality_ai_credit', model: 'Claude Sonnet 4.6', quantity: 51.28584, amount: 0.5128584 },
  ])('renders $label as a separate billing product bucket', async ({ product, label, sku, model, quantity, amount }) => {
    const rows = [
      makeUsageRow({
        day: '2025-06-10T10:00:00Z'.slice(0, 10),
        model, quantity, product, sku,
        quotaValue: PRICING.ENTERPRISE_AI_CREDIT_QUOTA,
        unitType: undefined,
        usageUnit: undefined,
        organization: 'test-org-one',
        costCenter: 'test-cost-center-one',
        grossAmount: amount,
        discountAmount: 0,
        netAmount: amount,
      }),
    ];

    render(
      <UserDetailsView
        user="test-user-one"
        rows={rows}
        userQuotaValue={PRICING.ENTERPRISE_AI_CREDIT_QUOTA}
        onBack={mockOnBack}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Cost per Product')).toBeInTheDocument();
      const table = within(screen.getByRole('table', { name: 'Cost per Product' }));
      expect(table.getByRole('rowheader', { name: label })).toBeInTheDocument();
      expect(table.queryByRole('rowheader', { name: 'Copilot' })).not.toBeInTheDocument();
    });
  });

  it('groups user spend by cost center and omits the table without cost centers', () => {
    const makeRow = (
      date: string,
      costCenter: string | undefined,
      quantity: number,
      grossAmount: number,
      discountAmount: number,
      netAmount: number
    ): NormalizedRow => {
      return makeUsageRow({
        day: `${date}T00:00:00Z`.slice(0, 10),
        model: 'test-model-one',
        quantity,
        unitType: undefined,
        usageUnit: undefined,
        costCenter,
        grossAmount,
        discountAmount,
        netAmount,
      });
    };
    const rows = [
      makeRow('2026-03-01', 'test-cost-center-one', 10, 0.4, 0.1, 0.3),
      makeRow('2026-03-02', 'test-cost-center-one', 5, 0.2, 0.05, 0.15),
      makeRow('2026-03-03', 'test-cost-center-two', 20, 0.8, 0.2, 0.6),
      makeRow('2026-03-04', undefined, 2, 0.08, 0, 0.08),
    ];

    const { rerender } = render(
      <UserDetailsView
        user="test-user-one"
        rows={rows}
        userQuotaValue={PRICING.BUSINESS_AI_CREDIT_QUOTA}
        onBack={mockOnBack}
      />
    );

    const table = screen.getByRole('table', { name: 'Cost per Cost Center' });
    const firstCostCenterRow = within(table).getByRole('row', { name: /^test-cost-center-one / });
    const secondCostCenterRow = within(table).getByRole('row', { name: /^test-cost-center-two / });

    expect(within(firstCostCenterRow).getByRole('rowheader', { name: 'test-cost-center-one' })).toBeInTheDocument();
    expect(firstCostCenterRow).toHaveTextContent('15.00');
    expect(firstCostCenterRow).toHaveTextContent('$0.60');
    expect(firstCostCenterRow).toHaveTextContent('-$0.15');
    expect(firstCostCenterRow).toHaveTextContent('$0.45');
    expect(within(secondCostCenterRow).getByRole('rowheader', { name: 'test-cost-center-two' })).toBeInTheDocument();
    expect(secondCostCenterRow).toHaveTextContent('20.00');
    expect(secondCostCenterRow).toHaveTextContent('$0.60');
    expect(within(table).queryByText('$0.08')).not.toBeInTheDocument();

    const dailyTable = screen.getByRole('table', { name: 'Daily Model Usage Breakdown' });
    expect(within(dailyTable).getByRole('columnheader', { name: 'Cost Center' })).toBeInTheDocument();
    expect(within(dailyTable).getAllByText('test-cost-center-one')).toHaveLength(2);
    expect(within(dailyTable).getByText('test-cost-center-two')).toBeInTheDocument();
    expect(within(dailyTable).getByText('—')).toBeInTheDocument();

    rerender(
      <UserDetailsView
        user="test-user-one"
        rows={[makeRow('2026-03-04', undefined, 2, 0.08, 0, 0.08)]}
        userQuotaValue={PRICING.BUSINESS_AI_CREDIT_QUOTA}
        onBack={mockOnBack}
      />
    );

    expect(screen.queryByRole('table', { name: 'Cost per Cost Center' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Cost Center' })).not.toBeInTheDocument();
  });

  it('omits cost center spend when billing fields are unavailable', () => {
    render(
      <UserDetailsView
        user="test-user-one"
        rows={createMockNormalizedRow([PRICING.BUSINESS_AI_CREDIT_QUOTA]).map((row) => ({
          ...row,
          user: 'test-user-one',
          costCenter: 'test-cost-center-one',
        }))}
        userQuotaValue={PRICING.BUSINESS_AI_CREDIT_QUOTA}
        onBack={mockOnBack}
      />
    );

    expect(screen.queryByRole('table', { name: 'Cost per Cost Center' })).not.toBeInTheDocument();
  });

  it('sums fractional AI credits across days for a cost center', () => {
    render(
      <UserDetailsView
        user="test-user-one"
        rows={[
          makeUsageRow({ user: 'test-user-one', costCenter: 'test-cost-center-one', quantity: 3,
            grossAmount: .03, discountAmount: 0, netAmount: .03 }),
          makeUsageRow({ user: 'test-user-one', costCenter: 'test-cost-center-one', quantity: 42.5,
            grossAmount: .425, discountAmount: 0, netAmount: .425 }),
        ]}
        userQuotaValue={PRICING.BUSINESS_AI_CREDIT_QUOTA}
        onBack={mockOnBack}
      />
    );

    const table = screen.getByRole('table', { name: 'Cost per Cost Center' });
    const costCenterRow = within(table).getByRole('row', { name: /^test-cost-center-one / });

    expect(within(table).getByRole('columnheader', { name: 'AI Credits' })).toBeInTheDocument();
    expect(costCenterRow).not.toBeNull();
    expect(costCenterRow).toHaveTextContent('45.50');
  });

  it('renders billed gross with zero net spend', async () => {
    const models = [
      { day: '2026-03-01T00:00:00Z'.slice(0, 10), model: 'Coding Agent model', quantity: 2 },
      { day: '2026-03-02T00:00:00Z'.slice(0, 10), model: 'Claude Opus 4.6', quantity: 24 },
    ];
    const rows = models.map(row => makeUsageRow({
      ...row,
      quotaValue: PRICING.ENTERPRISE_AI_CREDIT_QUOTA,
      unitType: undefined,
      usageUnit: undefined,
      product: 'copilot',
      sku: 'copilot_ai_credit',
      grossAmount: row.quantity * PRICING.AI_CREDIT_USD_VALUE,
      discountAmount: row.quantity * PRICING.AI_CREDIT_USD_VALUE,
      netAmount: 0,
    }));

    render(
      <UserDetailsView
        user="test-user-one"
        rows={rows}
        userQuotaValue={PRICING.ENTERPRISE_AI_CREDIT_QUOTA}
        onBack={mockOnBack}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Cost per Product')).toBeInTheDocument();
      expect(screen.getByText('Daily Model Usage Breakdown')).toBeInTheDocument();
      expect(screen.getAllByRole('columnheader', { name: 'Gross Amount' })).toHaveLength(2);
    });

    const dailyTable = screen.getByRole('table', { name: 'Daily Model Usage Breakdown' });
    for (const { model, quantity } of models) {
      const dailyRow = within(dailyTable).getAllByRole('row').find(row =>
        within(row).queryByRole('cell', { name: `- ${model}` })
      );
      expect(dailyRow).not.toBeNull();
      const cells = within(dailyRow!).getAllByRole('cell');
      expect(cells[2].textContent).toBe(`$${(quantity * PRICING.AI_CREDIT_USD_VALUE).toFixed(2)}`);
    }
  });

  it('uses usage-based billing columns in product and daily model breakdown tables', async () => {
    const rows = [makeUsageRow({
      day: '2026-06-01T00:00:00Z'.slice(0, 10),
      model: 'Auto: Claude Haiku 4.5',
      quantity: 42.5,
      product: 'copilot',
      sku: 'copilot_ai_credit',
      unitType: 'ai-credits',
      usageUnit: 'ai_credit',
      billingQuantity: 42.5,
      aicQuantity: 42.5,
      grossAmount: 0.425,
      discountAmount: 0.425,
      netAmount: 0,
    })];
    const contextValue = {
      usageArtifacts: makeUsageArtifacts([{
        user: 'test-user-one',
        totalCredits: 42.5,
        modelBreakdown: { 'Auto: Claude Haiku 4.5': 42.5 },
      }]),
      dailyBucketsArtifacts: makeDailyBucketsArtifacts([{
        date: '2026-06-01',
        user: 'test-user-one',
        model: 'Auto: Claude Haiku 4.5',
        used: 42.5,
      }]),
    } as React.ContextType<typeof AnalysisContext>;

    render(
      <AnalysisContext.Provider value={contextValue}>
        <UserDetailsView
          user="test-user-one"
          rows={rows}
          userQuotaValue={PRICING.BUSINESS_AI_CREDIT_QUOTA}
          onBack={mockOnBack}
        />
      </AnalysisContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Cost per Product')).toBeInTheDocument();
      expect(screen.getByText('Daily AI Credits by model')).toBeInTheDocument();
      expect(screen.getByText('Daily Model Usage Breakdown')).toBeInTheDocument();
      expect(screen.getAllByRole('columnheader', { name: 'AI Credits' })).toHaveLength(3);
      expect(screen.getAllByRole('columnheader', { name: 'Gross Amount' })).toHaveLength(2);
      expect(screen.queryByRole('columnheader', { name: 'AI Credits Gross' })).not.toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: 'Requests' })).not.toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: 'Gross' })).not.toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: 'Gross Cost' })).not.toBeInTheDocument();
    });

    const dailyTable = within(screen.getByRole('table', { name: 'Daily Model Usage Breakdown' }));
    const dailyRow = within(dailyTable.getByRole('row', { name: /- Auto: Claude Haiku 4\.5/ }));
    expect(dailyRow.getByRole('cell', { name: '42.50' })).toBeInTheDocument();
    expect(dailyRow.getByRole('cell', { name: '$0.43' })).toBeInTheDocument();

    const chartData = screen.getByTestId('composed-chart').getAttribute('data-chart') ?? '';
    expect(chartData).toContain('"Auto: Claude Haiku 4.5":42.5');
    expect(chartData).toContain('"totalCumulative":42.5');
    expect(screen.queryByTestId('reference-line')).not.toBeInTheDocument();
  });

  it('builds daily model chart data from detail aggregates when overview artifacts are unavailable', () => {
    const rows = [makeUsageRow({
      day: '2025-06-30T23:59:59Z'.slice(0, 10),
      model: 'test-model-one',
      quantity: 2,
    })];
    const contextValue = {
      usageArtifacts: makeUsageArtifacts([{
        user: 'test-user-one',
        totalCredits: 2,
        modelBreakdown: { 'test-model-one': 2 },
      }]),
      dailyBucketsArtifacts: makeDailyBucketsArtifacts([], {
        dateRange: { min: '2025-06-01', max: '2025-06-30' },
        dailyUserModelTotals: undefined,
      }),
    } as React.ContextType<typeof AnalysisContext>;

    render(
      <AnalysisContext.Provider value={contextValue}>
        <UserDetailsView
          user="test-user-one"
          rows={rows}
          userQuotaValue="unknown"
          onBack={mockOnBack}
        />
      </AnalysisContext.Provider>
    );

    expect(screen.getByTestId('composed-chart')).toHaveAttribute('data-chart', expect.stringContaining('"test-model-one":2'));
  });
});
