import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';

import { BillingGroupDetailsView, UserConsumptionMetrics, UserDetailsView } from '../helpers/detailFixtures';
import { CodingAgentUsageChart } from '@/components/charts/CodingAgentUsageChart';
import { DailyConsumptionChart } from '@/components/charts/DailyConsumptionChart';
import { ModelDailyStackedChart } from '@/components/charts/ModelDailyStackedChart';
import { UsersConsumptionHeatmap } from '@/components/charts/UsersConsumptionHeatmap';
import { AnalysisProvider } from '@/context/AnalysisContext';
import { getBillingCostLabels } from '@/utils/billingLabels';
import { aggregateDailyConsumption } from '@/utils/dailyConsumption';
import {
  buildDailyCodeReviewUsageFromArtifacts,
  buildDailyCodingAgentUsageFromArtifacts,
  buildDailyCumulativeDataFromArtifacts,
  buildDailyModelUsageFromArtifacts,
} from '@/utils/ingestion';

import { makeUsageRow } from '../helpers/makeNormalizedRow';
import { buildDailyBucketsArtifactsFromRows, buildUsageArtifactsFromRows } from '../helpers/normalizedArtifacts';
import { makeModelDailyArtifacts } from '../helpers/modelDailyArtifacts';
import { ingestRows } from '../helpers/aggregateRows';

jest.mock('recharts', () => {
  const Chart = ({ data }: { data: unknown }) => <div data-testid="date-chart">{JSON.stringify(data)}</div>;
  return {
    ResponsiveContainer: ({ children }: { children: ReactElement }) => children,
    BarChart: Chart, LineChart: Chart, ComposedChart: Chart,
    Bar: () => null, Line: () => null, XAxis: () => null, YAxis: () => null,
    CartesianGrid: () => null, Tooltip: () => null, Legend: () => null,
  };
});

const userRows = [
  makeUsageRow({
    day: '2024-02-20T23:59:59Z'.slice(0, 10), model: 'Code Review model',
    quantity: 3, inputTokens: 10, netAmount: 0.3,
  }),
  makeUsageRow({
    day: '2024-02-10T00:00:00Z'.slice(0, 10), model: 'Coding Agent model',
    quantity: 2, inputTokens: 0, netAmount: 0.2,
  }),
];
const periodRows = [
  ...userRows,
  makeUsageRow({ day: '2024-02-15T00:00:00Z'.slice(0, 10), user: 'test-user-two' }),
];
const daily = buildDailyBucketsArtifactsFromRows(periodRows);
const usage = buildUsageArtifactsFromRows(periodRows);
const modelDaily = makeModelDailyArtifacts(userRows);
const ingestionResult = ingestRows(periodRows);
const dates = [
  ...Array.from({ length: 29 }, (_, index) => `2024-02-${String(index + 1).padStart(2, '0')}`),
];

// Add a rendered contract here whenever a chart introduces a date axis.
const contracts: { name: string; render: () => ReactElement }[] = [
  {
    name: 'USD',
    render: () => <DailyConsumptionChart data={aggregateDailyConsumption(modelDaily.dailyConsumption, '2024-02')} />,
  },
  {
    name: 'cloud agent',
    render: () => <CodingAgentUsageChart data={buildDailyCodingAgentUsageFromArtifacts(daily)} />,
  },
  {
    name: 'code review',
    render: () => <CodingAgentUsageChart data={buildDailyCodeReviewUsageFromArtifacts(daily)} />,
  },
  {
    name: 'model trends',
    render: () => <ModelDailyStackedChart data={buildDailyModelUsageFromArtifacts(daily, usage)}
      models={Object.keys(usage.modelTotals)} modelColors={{}} />,
  },
  {
    name: 'user detail artifact chart and token trend',
    render: () => (
      <AnalysisProvider ingestionResult={ingestionResult} filename="test-report.csv" onReset={jest.fn()}>
        <UserDetailsView user="test-user-one" rows={periodRows}
          userQuotaValue="unknown" onBack={jest.fn()} />
      </AnalysisProvider>
    ),
  },
  {
    name: 'tokens with report-wide scope',
    render: () => <UserConsumptionMetrics rows={userRows} periodRows={periodRows} />,
  },
  ...['organization', 'cost center'].map(groupLabel => ({
    name: `${groupLabel} detail`,
    render: () => <BillingGroupDetailsView groupName="test-group-one" groupLabel={groupLabel}
      groupsLabel={`${groupLabel}s`} detailIdPrefix="test-group" rows={userRows} periodRows={periodRows} costLabels={getBillingCostLabels()} onBack={jest.fn()} />,
  })),
];

describe('billingMonth chart contracts', () => {
  it.each(contracts)('$name renders all days of the report month, not just active dates', ({ render: element }) => {
    render(element());
    for (const chart of screen.getAllByTestId('date-chart')) {
      const points: { date: string }[] = JSON.parse(chart.textContent ?? '[]');
      expect(points.map(point => point.date)).toEqual(dates);
    }
  });

  it('keeps token absence null and reported zero intact through the report month', () => {
    render(<UserConsumptionMetrics rows={userRows} periodRows={periodRows} />);
    const points = JSON.parse(screen.getByTestId('date-chart').textContent ?? '[]');
    expect(points[0].inputTokens).toBeNull();
    expect(points[9].inputTokens).toBe(0);
    expect(points[19].inputTokens).toBe(10);
    expect(points[28].inputTokens).toBeNull();
    expect(points).toHaveLength(29);
  });

  it('renders the SVG heatmap through the final day of the report month', () => {
    render(<UsersConsumptionHeatmap dailyCumulativeData={buildDailyCumulativeDataFromArtifacts(daily)}
      users={['test-user-one']} />);
    const heatmap = screen.getByRole('img');
    expect(heatmap).toHaveTextContent('2/1');
    expect(heatmap).toHaveTextContent('2/29');
    const columnDates = [...new Set(
      [...heatmap.querySelectorAll('g > title')].map(title => title.textContent?.split(':')[0])
    )];
    expect(columnDates).toEqual(dates.map(date => {
      const [, month, day] = date.split('-');
      return `${Number(month)}/${Number(day)}`;
    }));
  });
});
