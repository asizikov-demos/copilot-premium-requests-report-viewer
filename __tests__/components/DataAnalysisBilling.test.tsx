import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { DataAnalysis } from '@/components/DataAnalysis';
import { PRICING } from '@/constants/pricing';
import type { CSVData } from '@/types/csv';
import type { DailyConsumptionDatum } from '@/utils/dailyConsumption';
import { formatDecimalQuantity } from '@/utils/formatters';
import {
  normalizeRow,
} from '@/utils/ingestion';
import type { BillingArtifacts, IngestionResult, NormalizedRow, UsageArtifacts } from '@/utils/ingestion/types';

import { newFormatRows } from '../fixtures/newFormatCSVData';
import { ingestRows } from '../helpers/aggregateRows';

jest.mock('@/components/charts/DailyConsumptionChart', () => ({
  DailyConsumptionChart: ({ data }: { data: DailyConsumptionDatum[] }) => (
    <div data-testid="daily-consumption-chart">{JSON.stringify(data)}</div>
  ),
}));

// Mock ResizeObserver for Recharts ResponsiveContainer in JSDOM
beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

// Helper to create IngestionResult from raw CSV rows
function createIngestionResultFromRawRows(rows: CSVData[]): IngestionResult {
  const warnings: string[] = [];
  const normalizedRows = rows
    .map(row => normalizeRow(row, warnings))
    .filter((row): row is NormalizedRow => row !== null);
  return { ...ingestRows(normalizedRows), warnings };
}

function createIngestionResultWithBillingArtifacts(billingArtifacts: BillingArtifacts): IngestionResult {
  const result = ingestRows([]);
  result.outputs.billing = billingArtifacts;
  return result;
}

function makeBillingRow(overrides: Partial<CSVData> = {}): CSVData {
  return {
    date: '2026-03-01',
    username: 'test-user-one',
    product: 'copilot',
    sku: 'copilot_ai_credit',
    model: 'Coding Agent model',
    quantity: '2',
    total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
    applied_cost_per_quantity: String(PRICING.AI_CREDIT_USD_VALUE),
    ...overrides,
  };
}

function makeAicRows(): CSVData[] {
  return [
    makeBillingRow({
      gross_amount: '0.08', discount_amount: '0.08', net_amount: '0',
      organization: 'test-org-one', cost_center_name: '',
      aic_quantity: '8.68986', aic_gross_amount: '0.08689859999999999',
    }),
    makeBillingRow({
      username: 'test-user-two',
      gross_amount: '0.08', discount_amount: '0.08', net_amount: '0',
      organization: 'test-org-two', cost_center_name: 'test-cost-center-two',
      aic_quantity: '18.33306', aic_gross_amount: '0.1833306',
    }),
    makeBillingRow({
      date: '2026-03-02', username: 'test-user-three', model: 'Claude Opus 4.6', quantity: '24',
      gross_amount: '0.96', discount_amount: '0.96', net_amount: '0',
      organization: 'test-org-three', cost_center_name: '',
      aic_quantity: '12.3146', aic_gross_amount: '0.123146',
    }),
  ];
}

function makeUsageBasedRows(): CSVData[] {
  return [
    makeBillingRow({
      date: '2026-06-01', model: 'Auto: Claude Haiku 4.5', quantity: '42.5', unit_type: 'ai-credits',
      gross_amount: '0.425', discount_amount: '0.425', net_amount: '0',
      organization: 'test-org-one', cost_center_name: 'test-cost-center-one',
    }),
    makeBillingRow({
      date: '2026-06-01', username: 'test-user-two', model: 'Auto: Claude Haiku 4.5',
      quantity: '3', unit_type: 'requests',
      total_monthly_quota: String(PRICING.BUSINESS_AI_CREDIT_QUOTA),
      gross_amount: '0.12', discount_amount: '0', net_amount: '0.12',
      organization: 'test-org-one', cost_center_name: 'test-cost-center-one',
    }),
  ];
}

describe('DataAnalysis billing summary', () => {
  it('shows separately billed image generation in model, token, and billing views', () => {
    const imageModel = 'gpt-image-2.5-flare';
    const result = createIngestionResultFromRawRows([
      makeBillingRow({ date: '2026-12-10', model: 'test-model-one', input: '100', gross_amount: '0.25' }),
      makeBillingRow({
        date: '2026-12-10', model: imageModel, quantity: '2.5',
        gross_amount: '0.5', discount_amount: '0.125', net_amount: '0.375',
        input: '20', image_input: '0', image_output: '8',
      }),
      makeBillingRow({
        date: '2026-12-11', sku: 'image_generation_ai_credit', model: 'test-model-one',
        quantity: '1.25', image_output: '0',
      }),
    ]);
    render(<DataAnalysis ingestionResult={result} filename="test-image-report.csv" onReset={jest.fn()} />);

    expect(screen.getByText('Image Generation').closest('tr')).toHaveTextContent('3.75');

    fireEvent.click(screen.getAllByRole('button', { name: 'Models' })[0]);
    const topModels = within(screen.getByRole('table', { name: 'Top AI Credits models' }));
    expect(topModels.getByRole('row', { name: /gpt-image-2\.5-flare 2\.50 \$0\.50/ })).toBeInTheDocument();
    expect(topModels.getByRole('row', { name: /Image Generation: test-model-one 1\.25 —/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dec 11, 2026' }));
    const skuRow = within(screen.getByRole('table', { name: 'Dec 11, 2026 model consumption' }))
      .getByRole('row', { name: /Image Generation: test-model-one/ });
    expect(within(skuRow).getAllByRole('cell').slice(1).map(cell => cell.textContent))
      .toEqual(['1.25', '—', '—', '—', '—']);

    fireEvent.click(screen.getAllByRole('button', { name: 'AI Usage' })[0]);
    expect(within(screen.getByRole('table', { name: 'Users ranked by AI Credits consumption' }))
      .getByRole('row', { name: /test-user-one 5\.75/ })).toBeInTheDocument();
    const powerRow = within(screen.getByRole('table', { name: 'AI Credits user group heatmap' }))
      .getByRole('row', { name: /^Power/ });
    expect(within(powerRow).getAllByRole('cell').slice(-3).map(cell => cell.textContent)).toEqual(['—', '—', '—']);
    expect(screen.queryByText('Gross cost by group')).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Users' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'test-user-one' }));
    expect(screen.getByText('Consumed').parentElement).toHaveTextContent('5.8');
    expect(within(screen.getByRole('region', { name: 'Token usage by type' })).getByRole('img'))
      .toHaveAccessibleName('Token volume distribution across 120 reported tokens');
    const tokens = within(screen.getByRole('table', { name: 'Model Consumption Breakdown' }));
    expect(tokens.getByRole('row', { name: /^test-model-one/ })).toHaveTextContent('2(34.8%)');
    const imageRow = within(tokens.getByRole('row', { name: /gpt-image-2\.5-flare/ }));
    expect(imageRow.getAllByRole('cell').slice(-2).map(cell => cell.textContent)).toEqual(['0', '8(100.0%)']);
    const skuTokens = within(tokens.getByRole('row', { name: /Image Generation: test-model-one/ }));
    expect(skuTokens.getAllByRole('cell').slice(-2).map(cell => cell.textContent)).toEqual(['—', '0(0.0%)']);
  });

  it('does not show partial image-model or daily costs as reported zero', () => {
    const model = 'GPT Image 2.5 Flare';
    const result = createIngestionResultFromRawRows([
      makeBillingRow({ date: '2026-12-10', model, gross_amount: '0', discount_amount: '0', net_amount: '0' }),
      makeBillingRow({ date: '2026-12-11', model, quantity: '1' }),
      makeBillingRow({ date: '2026-12-11', model: 'test-model-one', gross_amount: '0', net_amount: '0' }),
    ]);
    render(<DataAnalysis ingestionResult={result} filename="test-image-report.csv" onReset={jest.fn()} />);

    const chartData = JSON.parse(screen.getByTestId('daily-consumption-chart').textContent ?? '');
    expect(chartData.slice(8, 11)).toEqual([
      { date: '2026-12-09', included: 0, additional: 0 },
      { date: '2026-12-10', included: 0, additional: 0 },
      { date: '2026-12-11', included: null, additional: null },
    ]);

    fireEvent.click(screen.getAllByRole('button', { name: 'Models' })[0]);
    const models = within(screen.getByRole('table', { name: 'Top AI Credits models' }));
    expect(models.getByRole('row', { name: /GPT Image 2\.5 Flare 3\.00 —/ })).toBeInTheDocument();
    const daily = screen.getByRole('table', { name: 'Daily consumption' });
    const costs = (day: string) => within(within(daily).getByRole('row', { name: new RegExp(day) }))
      .getAllByRole('cell').slice(-2).map(cell => cell.textContent);
    expect(costs('Dec 10, 2026')).toEqual(['$0.00', '$0.00']);
    expect(costs('Dec 11, 2026')).toEqual(['—', '—']);
  });

  it('shows app attribution in account, organization, model and AI usage views', () => {
    const result = createIngestionResultFromRawRows([
      makeBillingRow({ organization: 'test-org-one', quantity: '2' }),
      makeBillingRow({
        organization: 'test-org-one', username: 'test-user-one', user_id: 'test-id-one',
        app_client_id: 'test-app-one', quantity: '4', gross_amount: '0.5', net_amount: '0.37', input: '100',
      }),
      makeBillingRow({ organization: 'test-org-one', username: undefined, app_client_id: 'test-app-two', quantity: '3' }),
    ]);
    render(<DataAnalysis ingestionResult={result} filename="test-report.csv" onReset={jest.fn()} />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Users' })[0]);
    expect(within(screen.getByRole('table', { name: 'Copilot plan summary' })).getByRole('row', { name: 'Total 1 user' })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('table', { name: 'Users and apps' })).getByRole('button', { name: 'GitHub App: test-app-one' }));
    expect(screen.getByText('GitHub App installation (no signed-in user)')).toBeInTheDocument();
    expect(screen.getByText('Reported user IDs')).toBeInTheDocument();
    expect(screen.getByText('test-id-one')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Organizations' })[0]);
    const organization = screen.getByRole('button', { name: 'test-org-one' }).closest('tr')!;
    fireEvent.click(within(organization).getByRole('button', { name: 'View details' }));
    expect(screen.getByText(/^1 user$/)).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'Users and apps' })).getByRole('row', { name: /GitHub App: test-app-one.*\$0\.37/ })).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Models' })[0]);
    const models = within(screen.getByRole('table', { name: 'GitHub App usage by model' }));
    expect(models.getByRole('row', { name: 'test-app-one Coding Agent model 4.00 $0.37' })).toBeInTheDocument();
    expect(models.getByRole('row', { name: 'test-app-two Coding Agent model 3.00 —' })).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'AI Usage' })[0]);
    const ranked = within(screen.getByRole('table', { name: 'Users and apps ranked by AI Credits consumption' }));
    expect(ranked.getByText('GitHub App: test-app-one')).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'AI Credits concentration by top user groups' }))
      .getByRole('row', { name: 'Top user 1 22.2% 2.00' })).toBeInTheDocument();
  });

  it('formats overview and top-model AI Credits with the shared quantity formatter', () => {
    const quantity = 1234.567;
    const ingestionResult = createIngestionResultFromRawRows([
      makeBillingRow({
        model: 'test-model-one',
        quantity: String(quantity),
        unit_type: 'ai-credits',
        gross_amount: '12.35',
        discount_amount: '0',
        net_amount: '12.35',
      }),
    ]);
    render(<DataAnalysis ingestionResult={ingestionResult} filename="test-report.csv" onReset={jest.fn()} />);

    const formattedQuantity = formatDecimalQuantity(quantity);
    const billingCard = screen.getByText('Current Billing').parentElement;
    expect(billingCard).not.toBeNull();
    expect(within(billingCard as HTMLElement).getByText(`${formattedQuantity} AI Credits`)).toBeInTheDocument();
    expect(screen.getByText(`Total: ${formattedQuantity} AI Credits`)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Models' })[0]);
    const topModels = within(screen.getByRole('table', { name: 'Top AI Credits models' }));
    expect(topModels.getByText(formattedQuantity)).toBeInTheDocument();
  });

  it('renders model totals, row counts, and navigation from aggregates without retained rows', () => {
    const ingestionResult = createIngestionResultFromRawRows(makeAicRows());
    render(<DataAnalysis ingestionResult={ingestionResult} filename="test-report.csv" onReset={jest.fn()} />);
    expect(screen.getByRole('region', { name: 'Report information' })).toHaveTextContent('Total rows: 3');
    expect(screen.getAllByRole('button', { name: 'Organizations' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Cost Centers' }).length).toBeGreaterThan(0);
    const card = screen.getByRole('heading', { name: 'Model Details' }).closest('[class*="bg-(--bgColor-default)"]');
    expect(card).not.toBeNull();
    const models = within(within(card as HTMLElement).getByRole('table'));
    expect(models.getByText('Claude Opus 4.6')).toBeInTheDocument();
    expect(models.getByText('24.00')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Models' })[0]);
    const topModels = within(screen.getByRole('table', { name: 'Top AI Credits models' }));
    expect(topModels.getByText('Claude Opus 4.6')).toBeInTheDocument();
    expect(topModels.getByText('24.00')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Daily consumption' })).toBeInTheDocument();
  });

  it('places report information before the sidebar and outside the report content', () => {
    render(<DataAnalysis ingestionResult={createIngestionResultFromRawRows(makeAicRows())} filename="test-report.csv" onReset={jest.fn()} />);

    const info = screen.getByRole('region', { name: 'Report information' });
    const sidebar = screen.getByRole('complementary', { name: 'Navigation sidebar' });
    expect(info).toHaveTextContent('File: test-report.csv');
    expect(info).toHaveTextContent('Report window:');
    expect(info).toHaveTextContent('Total rows: 3');
    expect(info.nextElementSibling).toBe(sidebar);
    expect(sidebar.nextElementSibling).toContainElement(screen.getByRole('button', { name: 'Navigate to section: Overview' }));
  });

  it('renders report sections without a right-side summary panel', () => {
    render(<DataAnalysis ingestionResult={createIngestionResultFromRawRows(makeAicRows())} filename="test-report.csv" onReset={jest.fn()} />);

    expect(screen.queryByRole('heading', { name: 'Summary' })).not.toBeInTheDocument();
    expect(screen.queryByText('Monthly Quota')).not.toBeInTheDocument();
    expect(screen.queryByText(/Auto-selected/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('complementary')).toEqual([
      screen.getByRole('complementary', { name: 'Navigation sidebar' }),
    ]);
    expect(screen.getByRole('heading', { name: 'Model Details' })).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Users' })[0]);

    expect(screen.queryByRole('heading', { name: 'Summary' })).not.toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Copilot plan summary' })).toBeInTheDocument();
  });

  it('uses shared decorative category icons in report navigation', () => {
    render(<DataAnalysis ingestionResult={createIngestionResultFromRawRows(makeAicRows())} filename="test-report.csv" onReset={jest.fn()} />);

    const sidebar = screen.getAllByRole('navigation', { name: 'Report sections' })
      .find(nav => nav.querySelector('.octicon-home'));
    if (!sidebar) {
      throw new Error('Expected report navigation with category icons');
    }
    for (const [label, iconName] of [
      ['Overview', 'home'],
      ['Users', 'people'],
      ['Cost Centers', 'briefcase'],
      ['Organizations', 'organization'],
      ['Agent Adoption', 'agent'],
      ['Insights', 'light-bulb'],
      ['Models', 'ai-model'],
      ['AI Usage', 'credit-card'],
    ]) {
      const icon = within(sidebar).getByRole('button', { name: label }).querySelector('svg');
      expect(icon).toHaveClass(`octicon-${iconName}`);
      expect(icon).toHaveAttribute('aria-hidden', 'true');
      expect(icon).toHaveAttribute('width', '16');
      expect(icon).toHaveAttribute('height', '16');
    }
  });

  it.each([
    { view: 'Cost Centers', groupName: 'test-cost-center-one' },
    { view: 'Organizations', groupName: 'test-org-one' },
  ])('scopes $view detail USD consumption to the group on the full report month', async ({ view, groupName }) => {
    const sourceRows: CSVData[] = [
      {
        date: '2026-06-30T23:59:59Z',
        username: 'test-user-one',
        organization: 'test-org-one',
        cost_center_name: 'test-cost-center-one',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'test-model-one',
        quantity: '100',
        discount_amount: '1.25',
        net_amount: '0.75',
      },
      {
        date: '2026-06-15',
        username: 'test-user-two',
        organization: 'test-org-two',
        cost_center_name: 'test-cost-center-two',
        product: 'spark',
        sku: 'copilot_ai_credit',
        model: 'test-model-two',
        quantity: '200',
        discount_amount: '100',
        net_amount: '50',
      },
    ];
    const ingestionResult = createIngestionResultFromRawRows(sourceRows);
    render(<DataAnalysis ingestionResult={ingestionResult}
      filename="billing-export.csv" onReset={() => {}} />);
    fireEvent.click(screen.getAllByRole('button', { name: view })[0]);
    const groupRow = screen.getByRole('button', { name: new RegExp(groupName) }).closest('tr');
    expect(groupRow).not.toBeNull();
    fireEvent.click(within(groupRow!).getByRole('button', { name: 'View details' }));

    const consumption = await screen.findByRole('region', { name: 'Daily Consumption (USD)' });
    const productTable = screen.getByRole('table', { name: 'Spend per product' });
    expect(consumption.compareDocumentPosition(productTable) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(JSON.parse(within(consumption).getByTestId('daily-consumption-chart').textContent ?? '')).toEqual([
      ...Array.from({ length: 30 }, (_, index) => ({
        date: `2026-06-${String(index + 1).padStart(2, '0')}`,
        included: index === 29 ? 1.25 : 0,
        additional: index === 29 ? 0.75 : 0,
      })),
    ]);

    expect(screen.queryByRole('group', { name: 'Billing Period' })).not.toBeInTheDocument();
  });

  it('shows 50-user pages in organization details', async () => {
    const rows = Array.from({ length: 51 }, (_, index) => (
      makeBillingRow({
        username: `test-user-${index.toString().padStart(3, '0')}`,
        organization: 'test-org-one',
        cost_center_name: 'test-cost-center-one',
        model: 'test-model-one',
        quantity: '1',
      })
    ));
    render(<DataAnalysis ingestionResult={createIngestionResultFromRawRows(rows)}
      filename="organization.csv" onReset={jest.fn()} />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Organizations' })[0]);
    const organizationRow = screen.getByRole('button', { name: 'test-org-one' }).closest('tr');
    expect(organizationRow).not.toBeNull();
    fireEvent.click(within(organizationRow!).getByRole('button', { name: 'View details' }));

    const usersTable = within(await screen.findByRole('table', { name: 'Users' }));
    expect(usersTable.getAllByRole('row')).toHaveLength(51);
    expect(usersTable.getByText('test-user-000')).toBeInTheDocument();
    expect(usersTable.queryByText('test-user-050')).not.toBeInTheDocument();
    expect(screen.getByText('1–50 of 51')).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole('navigation', { name: 'Users pagination' })).getByRole('button', { name: 'Page 2' }));

    expect(usersTable.getAllByRole('row')).toHaveLength(2);
    expect(usersTable.getByText('test-user-050')).toBeInTheDocument();
    expect(screen.getByText('51–51 of 51')).toBeInTheDocument();
  });

  it('places full-month daily consumption below product costs without a month filter', () => {
    const ingestionResult = createIngestionResultFromRawRows([
      {
        date: '2026-06-30T23:59:59Z',
        username: 'test-user-one',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'test-model-one',
        quantity: '100',
        discount_amount: '1.25',
        net_amount: '0.75',
      },
      {
        date: '2026-06-01',
        username: 'test-user-two',
        product: 'spark',
        sku: 'copilot_ai_credit',
        model: 'test-model-two',
        quantity: '200',
        discount_amount: '2.5',
        net_amount: '1.5',
      },
    ]);
    render(<DataAnalysis ingestionResult={ingestionResult} filename="billing-export.csv" onReset={() => {}} />);

    const productHeading = screen.getByRole('heading', { name: 'Cost per Product' });
    const consumption = screen.getByRole('region', { name: 'Daily Consumption' });
    expect(productHeading.compareDocumentPosition(consumption) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(productHeading.parentElement).toHaveClass('border-b');
    expect(productHeading.parentElement).not.toHaveClass('bg-(--bgColor-muted)');
    expect(consumption.firstElementChild).toHaveClass('border-b');
    expect(consumption.firstElementChild).not.toHaveClass('bg-(--bgColor-muted)');
    expect(within(consumption).getByText('Included and additional usage by day in USD')).toBeInTheDocument();
    expect(JSON.parse(screen.getByTestId('daily-consumption-chart').textContent ?? '')).toEqual([
      ...Array.from({ length: 30 }, (_, index) => ({
        date: `2026-06-${String(index + 1).padStart(2, '0')}`,
        included: index === 29 ? 1.25 : index === 0 ? 2.5 : 0,
        additional: index === 29 ? 0.75 : index === 0 ? 1.5 : 0,
      })),
    ]);

    expect(screen.queryByRole('group', { name: 'Billing Period' })).not.toBeInTheDocument();
  });

  it('marks the active report section with aria-current', () => {
    const ingestionResult = createIngestionResultFromRawRows([{
      date: '2026-06-30',
      username: 'test-user-one',
      product: 'copilot',
      sku: 'copilot_ai_credit',
      model: 'test-model-one',
      quantity: '100',
      discount_amount: '1.25',
      net_amount: '0.75',
    }]);
    render(<DataAnalysis ingestionResult={ingestionResult} filename="billing-export.csv" onReset={() => {}} />);

    const nav = screen.getByRole('navigation', { name: 'Report sections' });
    expect(within(nav).getByRole('button', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(within(nav).getByRole('button', { name: 'Users' }));
    expect(within(nav).getByRole('button', { name: 'Users' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('button', { name: 'Overview' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('button', { name: 'Navigate to section: Users' })).toBeInTheDocument();
  });

  it('collapses accessible navigation without losing the active view', () => {
    const rows = [
      makeBillingRow({ date: '2026-03-01' }),
      makeBillingRow({ date: '2026-03-02' }),
    ];
    const { unmount } = render(<DataAnalysis ingestionResult={createIngestionResultFromRawRows(rows)} filename="test-report.csv" onReset={jest.fn()} />);
    const nav = screen.getByRole('navigation', { name: 'Report sections' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Users' }));
    const toggle = screen.getByRole('button', { name: 'Collapse sidebar' });
    toggle.focus();
    fireEvent.click(toggle);

    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAccessibleName('Expand sidebar');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', nav.id);
    expect(within(nav).getByRole('button', { name: 'Users' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('button', { name: 'Users' }).querySelector('.sr-only')).toHaveTextContent('Users');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(nav).getByRole('button', { name: 'Users' }).querySelector('.sr-only')).toBeNull();

    fireEvent.click(toggle);
    unmount();
    render(<DataAnalysis ingestionResult={createIngestionResultFromRawRows(rows)} filename="test-report.csv" onReset={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('navigates through the compact section menu', () => {
    render(<DataAnalysis ingestionResult={createIngestionResultFromRawRows(makeAicRows())} filename="test-report.csv" onReset={jest.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Navigate to section: Overview' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Organizations' }));
    expect(screen.getByRole('button', { name: 'Navigate to section: Organizations' })).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Report sections' })).getByRole('button', { name: 'Organizations' })).toHaveAttribute('aria-current', 'page');
  });

  it('omits daily consumption when commercial fields are absent', () => {
    const ingestionResult = createIngestionResultFromRawRows([{
      date: '2026-06-30',
      username: 'test-user-one',
      sku: 'copilot_ai_credit',
      model: 'test-model-one',
      quantity: '100',
      input: '100',
    }]);
    render(<DataAnalysis ingestionResult={ingestionResult} filename="token-export.csv" onReset={() => {}} />);

    expect(screen.queryByRole('region', { name: 'Daily Consumption' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('daily-consumption-chart')).not.toBeInTheDocument();
  });

  it('renders billing summary when cost fields are present', async () => {
    const ingestionResult = createIngestionResultFromRawRows(newFormatRows);
    render(<DataAnalysis ingestionResult={ingestionResult} filename="billing-export.csv" onReset={() => {}} />);

    // Wait for the billing summary to render from streamed artifacts.
    await waitFor(() => {
      const billing = screen.getByLabelText('billing-summary');
      expect(billing).toBeInTheDocument();
      // New compact format uses abbreviated labels
      expect(billing).toHaveTextContent(/Gross/i);
      expect(billing).toHaveTextContent(/Additional usage/i);
    });

    expect(screen.queryByText('Usage-based billing preview')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'AI Usage' }).length).toBeGreaterThan(0);
  });

  it('renders supplied AI-credit billing totals without legacy pool estimates', async () => {
    const billingArtifacts: BillingArtifacts = {
      totals: {
        gross: 1,
        discount: 0,
        net: 1,
        aicQuantity: 100,
        aicGrossAmount: 1,
      },
      users: [],
      userMap: new Map(),
      orgTotals: new Map(),
      costCenterTotals: new Map(),
      billingByModel: new Map(),
      hasAnyBillingData: true,
      hasAnyAicData: true,
      specialBuckets: [],
    };
    const ingestionResult = createIngestionResultWithBillingArtifacts(billingArtifacts);

    render(<DataAnalysis ingestionResult={ingestionResult} filename="stored-billing.csv" onReset={() => {}} />);

    await waitFor(() => {
      const summary = screen.getByLabelText('billing-summary');
      expect(summary).toHaveTextContent('Gross cost');
      expect(summary).toHaveTextContent('$1.00');
      expect(summary).not.toHaveTextContent('additional usage gross');
    });
    expect(screen.queryByRole('region', { name: 'Daily Consumption' })).not.toBeInTheDocument();
  });

  it('renders AI Credits overview without legacy billing preview links or gross columns', async () => {
    const ingestionResult = createIngestionResultFromRawRows(makeAicRows());
    render(<DataAnalysis ingestionResult={ingestionResult} filename="billing-export.csv" onReset={() => {}} />);

    await waitFor(() => {
      expect(screen.queryByText('Usage-based billing preview')).not.toBeInTheDocument();
      expect(screen.queryByText(/Learn more about usage-based billing/)).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'gh.io/copilot-billing-blog' })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'gh.io/billing-preview' })).not.toBeInTheDocument();
      expect(screen.getAllByText('AI Credits').length).toBeGreaterThan(0);
      expect(screen.getByLabelText('billing-summary')).toHaveTextContent('Gross cost');
      expect(screen.getByLabelText('billing-summary')).toHaveTextContent('Additional usage');
      expect(screen.queryByRole('columnheader', { name: 'AI Credits Gross' })).not.toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'AI Usage' }).length).toBeGreaterThan(0);
    });
  });

  it('renders the AI Credits group heatmap on AI Usage', async () => {
    const ingestionResult = createIngestionResultFromRawRows(makeAicRows());
    render(<DataAnalysis ingestionResult={ingestionResult} filename="billing-export.csv" onReset={() => {}} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'AI Usage' })[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'AI Usage' })).toBeInTheDocument();
      expect(screen.getByText('AI Credits Group Heatmap')).toBeInTheDocument();
      expect(screen.getByRole('table', { name: 'AI Credits user group heatmap' })).toBeInTheDocument();
      expect(screen.getByText('Users by group')).toBeInTheDocument();
    });
  });

  it.each([
    { view: 'Cost Centers', group: 'test-cost-center-two', product: 'Cloud Agent' },
    { view: 'Organizations', group: 'test-org-three', product: 'Copilot' },
  ])('renders AI Credits columns and product details for $view', async ({ view, group, product }) => {
    const ingestionResult = createIngestionResultFromRawRows(makeAicRows());
    render(<DataAnalysis ingestionResult={ingestionResult} filename="billing-export.csv" onReset={() => {}} />);
    fireEvent.click(screen.getAllByRole('button', { name: view })[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: view })).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: 'AI Credits' })).toBeInTheDocument();
    });

    const groupButton = screen.getByRole('button', { name: group });
    const groupRow = groupButton.closest('tr')!;
    fireEvent.click(groupButton);

    await waitFor(() => {
      expect(groupButton).toHaveAttribute('aria-expanded', 'true');
      const table = within(groupRow.nextElementSibling as HTMLElement).getByRole('table');
      expect(within(table).getByText(product)).toBeInTheDocument();
    });
  });

  it('renders the top three AI Credits models on the Models page with mixed AIC fields', async () => {
    const aicRows: CSVData[] = [
      {
        date: '2026-03-01',
        username: 'test-user-one',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'Model Alpha',
        quantity: '10',
        total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
        organization: 'test-org-one',
        cost_center_name: 'test-cost-center-one',
        aic_quantity: '50',
        aic_gross_amount: '0.5',
      },
      {
        date: '2026-03-02',
        username: 'test-user-two',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'Model Beta',
        quantity: '20',
        total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
        organization: 'test-org-one',
        cost_center_name: 'test-cost-center-one',
        aic_quantity: '100',
        aic_gross_amount: '1',
      },
      {
        date: '2026-03-03',
        username: 'test-user-three',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'Model Gamma',
        quantity: '5',
        total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
        organization: 'test-org-two',
        cost_center_name: 'test-cost-center-two',
        aic_quantity: '30',
        aic_gross_amount: '0.3',
      },
      {
        date: '2026-03-04',
        username: 'test-user-four',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'Model Delta',
        quantity: '8',
        total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
        organization: 'test-org-two',
        cost_center_name: 'test-cost-center-two',
        aic_quantity: '80',
        aic_gross_amount: '0.8',
      },
      {
        date: '2026-03-05',
        username: 'test-user-five',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'Model Epsilon',
        quantity: '12',
        total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
        organization: 'test-org-three',
        cost_center_name: 'test-cost-center-three',
        aic_gross_amount: '1.2',
      },
    ];

    const ingestionResult = createIngestionResultFromRawRows(aicRows);
    render(<DataAnalysis ingestionResult={ingestionResult} filename="billing-export.csv" onReset={() => {}} />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Models' })[0]);

    const topModelsTable = await screen.findByRole('table', { name: 'Top AI Credits models' });
    const rows = within(topModelsTable).getAllByRole('row');

    expect(screen.getByText(/Top 3 models drive/)).toHaveTextContent('Top 3 models drive 76.4% of total AI Credits consumption.');
    expect(rows).toHaveLength(4);
    expect(rows[1]).toHaveTextContent('#1');
    expect(rows[1]).toHaveTextContent('Model Beta');
    expect(rows[1]).toHaveTextContent('20.00');
    expect(rows[1]).toHaveTextContent('36.4%');
    expect(rows[2]).toHaveTextContent('Model Epsilon');
    expect(rows[2]).toHaveTextContent('12.00');
    expect(rows[2]).toHaveTextContent('21.8%');
    expect(rows[3]).toHaveTextContent('Model Alpha');
    expect(rows[3]).toHaveTextContent('18.2%');
    expect(within(topModelsTable).queryByText('Model Delta')).not.toBeInTheDocument();
    expect(within(topModelsTable).queryByText('Model Gamma')).not.toBeInTheDocument();
  });

  it('renders AI Credits columns for zero-value new-format AIC fields', async () => {
    const zeroAicRows: CSVData[] = [{
      date: '2026-03-01',
      username: 'test-user-one',
      product: 'copilot',
      sku: 'copilot_ai_credit',
      model: 'Claude Opus 4.6',
      quantity: '2',
      total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
      applied_cost_per_quantity: String(PRICING.AI_CREDIT_USD_VALUE),
      gross_amount: '0.08',
      discount_amount: '0.08',
      net_amount: '0',
      organization: 'test-org-one',
      cost_center_name: 'test-cost-center-one',
      aic_quantity: '0',
      aic_gross_amount: '0',
    }];

    const ingestionResult = createIngestionResultFromRawRows(zeroAicRows);
    render(<DataAnalysis ingestionResult={ingestionResult} filename="billing-export.csv" onReset={() => {}} />);

    await waitFor(() => {
      expect(screen.queryByText('Usage-based billing preview')).not.toBeInTheDocument();
      expect(screen.getByLabelText('billing-summary')).toHaveTextContent('Additional usage');
      expect(screen.queryByRole('columnheader', { name: 'AI Credits Gross' })).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Cost Centers' })[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Cost Centers' })).toBeInTheDocument();
      expect(screen.getAllByRole('columnheader', { name: 'AI Credits' }).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Organizations' })[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Organizations' })).toBeInTheDocument();
      expect(screen.getAllByRole('columnheader', { name: 'AI Credits' }).length).toBeGreaterThan(0);
    });
  });

  it('shows AI-credit quantity when optional primary billing fields are absent', async () => {
    const aicOnlyRows: CSVData[] = [{
      date: '2026-03-01',
      username: 'test-user-one',
      product: 'copilot',
      sku: 'copilot_ai_credit',
      model: 'Claude Opus 4.6',
      quantity: '2',
      total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
      organization: 'test-org-one',
      cost_center_name: 'test-cost-center-one',
      aic_quantity: '12.5',
      aic_gross_amount: '0.125',
    }];

    const ingestionResult = createIngestionResultFromRawRows(aicOnlyRows);
    render(<DataAnalysis ingestionResult={ingestionResult} filename="billing-export.csv" onReset={() => {}} />);

    await waitFor(() => {
      expect(screen.getByText('Cost per Product')).toBeInTheDocument();
    });

    const productHeader = screen.getByRole('columnheader', { name: 'Product' });
    const productTable = productHeader.closest('table');
    expect(productTable).not.toBeNull();
    const table = within(productTable!);

    expect(table.getByRole('columnheader', { name: 'AI Credits' })).toBeInTheDocument();
    expect(table.queryByRole('columnheader', { name: 'AI Credits Gross' })).not.toBeInTheDocument();
    expect(table.queryByRole('columnheader', { name: 'Gross' })).not.toBeInTheDocument();
    expect(table.queryByRole('columnheader', { name: 'Discount' })).not.toBeInTheDocument();
    expect(table.queryByRole('columnheader', { name: 'Net' })).not.toBeInTheDocument();
    expect(table.getByText('2.00')).toBeInTheDocument();
  });

  it('renames discount and net billing labels for usage-based AI Credits reports', async () => {
    const ingestionResult = createIngestionResultFromRawRows(makeUsageBasedRows());
    render(<DataAnalysis ingestionResult={ingestionResult} filename="usage-based.csv" onReset={() => {}} />);

    await waitFor(() => {
      const billing = screen.getByLabelText('billing-summary');
      expect(billing).toHaveTextContent('Included credits');
      expect(billing).toHaveTextContent('Additional usage');
      expect(billing).not.toHaveTextContent('Discounts');
      expect(billing).not.toHaveTextContent('Net cost');
      expect(screen.getByText('Current Billing')).toBeInTheDocument();
      expect(screen.getByText('Licenses')).toBeInTheDocument();
      expect(screen.queryByLabelText('ai-credits-summary')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'AI Credits by Model' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Requests by Model' })).not.toBeInTheDocument();
      expect(screen.getByText('Total: 42.50 AI Credits')).toBeInTheDocument();
      expect(screen.getByText('Auto Mode Savings')).toBeInTheDocument();
      expect(screen.getByText(/10% AI Credits discount/)).toBeInTheDocument();
      expect(screen.getAllByText('42.50').length).toBeGreaterThan(0);
      expect(screen.getAllByText('$0.47').length).toBeGreaterThan(0);
      expect(screen.getAllByText('$0.05').length).toBeGreaterThan(0);
      expect(screen.getByText('$0.05 saved')).toBeInTheDocument();
      expect(screen.getAllByRole('columnheader', { name: 'Included Credits' }).length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByRole('columnheader', { name: 'Additional usage' }).length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByRole('button', { name: 'Insights' }).length).toBeGreaterThan(0);
      expect(screen.queryByRole('button', { name: 'Cost Optimization' })).not.toBeInTheDocument();
    });

    const productHeader = screen.getByRole('columnheader', { name: 'Product' });
    const productTable = productHeader.closest('table');
    expect(productTable).not.toBeNull();
    expect(within(productTable!).getByRole('columnheader', { name: 'AI Credits' })).toBeInTheDocument();
    expect(within(productTable!).queryByRole('columnheader', { name: 'Requests' })).not.toBeInTheDocument();
    expect(within(productTable!).queryByRole('columnheader', { name: 'AI Credits Gross' })).not.toBeInTheDocument();

    const autoModeSavingsHeading = screen.getByRole('heading', { name: 'Auto Mode Savings' });
    const autoModeSavingsCard = autoModeSavingsHeading.closest('[class*="bg-(--bgColor-default)"]');
    expect(autoModeSavingsCard).not.toBeNull();
    const autoModeSavingsTable = within(autoModeSavingsCard as HTMLElement).getByRole('table');
    expect(within(autoModeSavingsTable).getByRole('columnheader', { name: 'AI Credits' })).toBeInTheDocument();
    expect(within(autoModeSavingsTable).queryByRole('columnheader', { name: 'Requests' })).not.toBeInTheDocument();
    expect(within(autoModeSavingsTable).getAllByText('42.50').length).toBeGreaterThan(0);
    expect(within(autoModeSavingsTable).queryByText('45.50')).not.toBeInTheDocument();

    const modelDetailsHeading = screen.getByRole('heading', { name: 'Model Details' });
    const modelDetailsCard = modelDetailsHeading.closest('[class*="bg-(--bgColor-default)"]');
    expect(modelDetailsCard).not.toBeNull();
    const modelDetailsTable = within(modelDetailsCard as HTMLElement).getByRole('table');
    expect(within(modelDetailsTable).getByRole('columnheader', { name: 'AI Credits' })).toBeInTheDocument();
    expect(within(modelDetailsTable).getByRole('columnheader', { name: 'Gross Amount' })).toBeInTheDocument();
    expect(within(modelDetailsTable).getByRole('columnheader', { name: 'Included Credits' })).toBeInTheDocument();
    expect(within(modelDetailsTable).getByRole('columnheader', { name: 'Additional usage' })).toBeInTheDocument();
    expect(within(modelDetailsTable).queryByRole('columnheader', { name: 'Requests' })).not.toBeInTheDocument();
    expect(within(modelDetailsTable).queryByRole('columnheader', { name: 'AI Credits Gross' })).not.toBeInTheDocument();
    expect(within(modelDetailsTable).queryByRole('columnheader', { name: 'Gross' })).not.toBeInTheDocument();
    expect(within(modelDetailsTable).getByText('42.50')).toBeInTheDocument();
    expect(within(modelDetailsTable).queryByText('45.50')).not.toBeInTheDocument();
  });

  it('paginates Model Details in 20-row pages on the overview', () => {
    const modelRows = Array.from({ length: 21 }, (_, index) => (
      makeBillingRow({
        model: `test-model-${index.toString().padStart(2, '0')}`,
        quantity: String(21 - index),
      })
    ));
    render(<DataAnalysis ingestionResult={createIngestionResultFromRawRows(modelRows)} filename="models.csv" onReset={jest.fn()} />);

    const modelDetailsHeading = screen.getByRole('heading', { name: 'Model Details' });
    const modelDetailsCard = modelDetailsHeading.closest('[class*="bg-(--bgColor-default)"]');
    expect(modelDetailsCard).not.toBeNull();
    const modelDetailsTable = within(modelDetailsCard as HTMLElement).getByRole('table');

    expect(within(modelDetailsTable).getAllByRole('row')).toHaveLength(21);
    expect(within(modelDetailsTable).getByText('test-model-00')).toBeInTheDocument();
    expect(within(modelDetailsTable).queryByText('test-model-20')).not.toBeInTheDocument();

    fireEvent.click(within(modelDetailsCard as HTMLElement).getByRole('button', { name: 'Page 2' }));

    expect(within(modelDetailsTable).getAllByRole('row')).toHaveLength(2);
    expect(within(modelDetailsTable).getByText('test-model-20')).toBeInTheDocument();
    expect(within(modelDetailsTable).queryByText('test-model-00')).not.toBeInTheDocument();
    expect(within(modelDetailsCard as HTMLElement).getByText('21–21 of 21')).toBeInTheDocument();
  });

  it('renders AI-credit model trends while rejecting request-unit rows', async () => {
    const ingestionResult = createIngestionResultFromRawRows(makeUsageBasedRows());
    render(<DataAnalysis ingestionResult={ingestionResult} filename="usage-based.csv" onReset={() => {}} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Models' })[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Model Usage Trends' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Daily AI Credits by Model' })).toBeInTheDocument();
      expect(screen.getByText('Daily stacked AI Credits by model (UTC)')).toBeInTheDocument();
      expect(screen.queryByText('No model usage data available for the selected period.')).not.toBeInTheDocument();
    });
  });

  it.each(['Cost Centers', 'Organizations'])('uses usage-based billing labels in %s', async (view) => {
    const ingestionResult = createIngestionResultFromRawRows(makeUsageBasedRows());
    render(<DataAnalysis ingestionResult={ingestionResult} filename="usage-based.csv" onReset={() => {}} />);
    fireEvent.click(screen.getAllByRole('button', { name: view })[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: view })).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: 'Gross Amount' })).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: 'Included Credits' })).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: 'Additional usage' })).toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: 'AI Credits Gross' })).not.toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: 'Gross' })).not.toBeInTheDocument();
    });
  });

  it('keeps Insights available when switching AI-credit reports', async () => {
    const usageBasedRows: CSVData[] = [
      {
        date: '2026-06-01',
        username: 'test-user-one',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'Auto: Claude Haiku 4.5',
        quantity: '42.5',
        unit_type: 'ai-credits',
        applied_cost_per_quantity: String(PRICING.AI_CREDIT_USD_VALUE),
        gross_amount: '0.425',
        discount_amount: '0.425',
        net_amount: '0',
        total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
        organization: 'test-org-one',
        cost_center_name: 'test-cost-center-one',
      },
    ];
    const firstReport = createIngestionResultFromRawRows(newFormatRows);
    const usageBasedReport = createIngestionResultFromRawRows(usageBasedRows);
    const { rerender } = render(
      <DataAnalysis ingestionResult={firstReport} filename="first-report.csv" onReset={() => {}} />
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Insights' })[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Consumption Insights' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Cost Optimization' })).not.toBeInTheDocument();
    });

    rerender(<DataAnalysis ingestionResult={usageBasedReport} filename="usage-based.csv" onReset={() => {}} />);

    await waitFor(() => {
      expect(screen.getByText('usage-based.csv')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Consumption Insights' })).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Insights' }).length).toBeGreaterThan(0);
      expect(screen.queryByRole('button', { name: 'Cost Optimization' })).not.toBeInTheDocument();
    });
  });

  it('renders cost per product and per-model billing details on the overview page', async () => {
    const billingRows: CSVData[] = [
      {
        date: '2025-10-01',
        username: 'test-user-one',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'Claude Sonnet 4',
        quantity: '3.6',
        total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
        applied_cost_per_quantity: String(PRICING.AI_CREDIT_USD_VALUE),
        gross_amount: '0.144',
        discount_amount: '0.010',
        net_amount: '0.134',
        cost_center_name: 'test-cost-center-one',
      },
      {
        date: '2025-10-02',
        username: 'test-user-two',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'Coding Agent',
        quantity: '2',
        total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
        applied_cost_per_quantity: String(PRICING.AI_CREDIT_USD_VALUE),
        gross_amount: '0.080',
        discount_amount: '0.020',
        net_amount: '0.060',
        cost_center_name: 'test-cost-center-one',
      },
      {
        date: '2025-10-03',
        username: 'test-user-three',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'Code Review',
        quantity: '1',
        total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
        applied_cost_per_quantity: String(PRICING.AI_CREDIT_USD_VALUE),
        gross_amount: '0.040',
        discount_amount: '0.005',
        net_amount: '0.035',
        cost_center_name: 'test-cost-center-one',
      },
      {
        date: '2025-10-04',
        username: 'test-user-four',
        product: 'spark',
        sku: 'copilot_ai_credit',
        model: 'Claude Sonnet 4.5',
        quantity: '4',
        total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
        applied_cost_per_quantity: String(PRICING.AI_CREDIT_USD_VALUE),
        gross_amount: '0.160',
        discount_amount: '0.000',
        net_amount: '0.160',
        cost_center_name: 'test-cost-center-one',
      },
      {
        date: '2025-10-05',
        username: 'test-user-five',
        product: 'code_quality',
        sku: 'code_quality_ai_credit',
        model: 'Claude Sonnet 4.6',
        quantity: '51.28584',
        total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
        applied_cost_per_quantity: String(PRICING.AI_CREDIT_USD_VALUE),
        gross_amount: '0.5128584',
        discount_amount: '0.000',
        net_amount: '0.5128584',
        cost_center_name: 'test-cost-center-one',
      },
    ];

    const ingestionResult = createIngestionResultFromRawRows(billingRows);
    render(<DataAnalysis ingestionResult={ingestionResult} filename="billing-export.csv" onReset={() => {}} />);

    await waitFor(() => {
      expect(screen.getByText('Cost per Product')).toBeInTheDocument();
      expect(screen.getByText('Copilot')).toBeInTheDocument();
      expect(screen.getAllByText('Spark').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Cloud Agent').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Code Review').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Code Quality').length).toBeGreaterThan(0);
      expect(screen.getAllByRole('button', { name: 'Insights' }).length).toBeGreaterThan(0);

      expect(screen.getByText('Claude Sonnet 4')).toBeInTheDocument();
      expect(screen.getByText('Claude Sonnet 4.5')).toBeInTheDocument();
      expect(screen.getAllByText('$0.14').length).toBeGreaterThan(0);
      expect(screen.getAllByText('-$0.01').length).toBeGreaterThan(0);
      expect(screen.getAllByText('$0.13').length).toBeGreaterThan(0);
    });
  });

  it('renders Auto Mode savings by base model with total savings', async () => {
    const billingRows: CSVData[] = [
      {
        date: '2026-04-01',
        username: 'test-user-one',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'Auto: GPT-5.3-Codex',
        quantity: '0.9',
        total_monthly_quota: String(PRICING.BUSINESS_AI_CREDIT_QUOTA),
        applied_cost_per_quantity: String(PRICING.AI_CREDIT_USD_VALUE),
        gross_amount: '0.036',
        discount_amount: '0',
        net_amount: '0.036',
        organization: 'test-org-one',
        cost_center_name: 'test-cost-center-one',
      },
    ];

    const ingestionResult = createIngestionResultFromRawRows(billingRows);
    render(<DataAnalysis ingestionResult={ingestionResult} filename="billing-export.csv" onReset={() => {}} />);

    await waitFor(() => {
      expect(screen.getByText('Auto Mode Savings')).toBeInTheDocument();
      expect(screen.getByText('GPT-5.3-Codex')).toBeInTheDocument();
      expect(screen.getAllByText('0.90').length).toBeGreaterThan(0);
      expect(screen.getAllByText('$0.04').length).toBeGreaterThan(0);
      expect(screen.getAllByText('$0.00').length).toBeGreaterThan(0);
      expect(screen.getByText('$0.00 saved')).toBeInTheDocument();
    });
  });

  it.each([
    { product: 'spark', label: 'Spark', sku: 'copilot_ai_credit', model: 'Claude Sonnet 4.5', quantity: '4', amount: '0.160' },
    { product: 'code_quality', label: 'Code Quality', sku: 'code_quality_ai_credit', model: 'Claude Sonnet 4.6', quantity: '51.28584', amount: '0.5128584' },
  ])('shows $label as a separate product inside cost center breakdowns', async ({ product, label, sku, model, quantity, amount }) => {
    const billingRows: CSVData[] = [
      makeBillingRow({
        date: '2025-10-01',
        model: 'Claude Sonnet 4',
        quantity: '1',
        gross_amount: '0.040',
        discount_amount: '0.000',
        net_amount: '0.040',
        cost_center_name: 'test-cost-center-one',
      }),
      makeBillingRow({
        date: '2025-10-02',
        username: 'test-user-two',
        product, sku, model, quantity,
        gross_amount: amount,
        discount_amount: '0.000',
        net_amount: amount,
        cost_center_name: 'test-cost-center-one',
      }),
    ];

    const ingestionResult = createIngestionResultFromRawRows(billingRows);
    render(<DataAnalysis ingestionResult={ingestionResult} filename="billing-export.csv" onReset={() => {}} />);

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Cost Centers' }).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Cost Centers' })[0]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /test-cost-center-one/i })).toBeInTheDocument();
    });

    const groupButton = screen.getByRole('button', { name: /test-cost-center-one/i });
    const groupRow = groupButton.closest('tr')!;
    fireEvent.click(groupButton);

    await waitFor(() => {
      expect(groupButton).toHaveAttribute('aria-expanded', 'true');
      const table = within(groupRow.nextElementSibling as HTMLElement).getByRole('table');
      expect(within(table).getByText(label)).toBeInTheDocument();
      expect(within(table).getByText('Copilot')).toBeInTheDocument();
    });
  });

  it('keeps unattributed Code Review credits in grouped billing without inventing a user', async () => {
    const billingRows: CSVData[] = [
      {
        date: '2025-10-01',
        username: '',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'Code Review',
        quantity: '3',
        total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
        applied_cost_per_quantity: String(PRICING.AI_CREDIT_USD_VALUE),
        gross_amount: '0.120',
        discount_amount: '0.000',
        net_amount: '0.120',
        organization: 'test-org-one',
        cost_center_name: 'test-cost-center-one',
      },
      {
        date: '2025-10-02',
        username: 'test-user-one',
        product: 'copilot',
        sku: 'copilot_ai_credit',
        model: 'Code Review',
        quantity: '2',
        total_monthly_quota: String(PRICING.ENTERPRISE_AI_CREDIT_QUOTA),
        applied_cost_per_quantity: String(PRICING.AI_CREDIT_USD_VALUE),
        gross_amount: '0.080',
        discount_amount: '0.000',
        net_amount: '0.080',
        organization: 'test-org-one',
        cost_center_name: 'test-cost-center-one',
      },
    ];

    const ingestionResult = createIngestionResultFromRawRows(billingRows);
    const usage = ingestionResult.outputs.usage as UsageArtifacts;
    const billing = ingestionResult.outputs.billing as BillingArtifacts;
    expect(usage.userCount).toBe(1);
    expect(usage.specialBuckets).toEqual([
      expect.objectContaining({ label: 'Unattributed AI Credits', totalCredits: 3 }),
    ]);
    expect(usage.modelTotals['Code Review']).toBe(5);
    expect(billing.billingByModel.get('Code Review')?.quantity).toBe(5);
    render(<DataAnalysis ingestionResult={ingestionResult} filename="billing-export.csv" onReset={() => {}} />);

    await waitFor(() => {
      expect(screen.getAllByText('Code Review').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Cost Centers' })[0]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /test-cost-center-one/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /test-cost-center-one/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Code Review').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Organizations' })[0]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /test-org-one/i })).toBeInTheDocument();
    });

    const organizationRow = screen.getByRole('button', { name: /test-org-one/i }).closest('tr');
    expect(organizationRow).not.toBeNull();
    expect(within(organizationRow as HTMLTableRowElement).getByText('1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /test-org-one/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Code Review').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Insights' })[0]);

    await waitFor(() => {
      expect(screen.getByText('Feature reach')).toBeInTheDocument();
      expect(screen.getAllByText('Code Review').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Agent Adoption' })[0]);
    expect(screen.getAllByText('Unattributed AI Credits').length).toBeGreaterThan(0);
  });
});
