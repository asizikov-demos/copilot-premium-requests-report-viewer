'use client';

import { useMemo } from 'react';
import { CopyIcon } from '@primer/octicons-react';

import { DailyConsumptionChart } from '@/components/charts/DailyConsumptionChart';
import { ModelDailyStackedChart } from '@/components/charts/ModelDailyStackedChart';
import { dataVizColor } from '@/constants/primerTokens';
import { useAnalysisContext } from '@/context/AnalysisContext';
import type { BillingCostLabels } from '@/utils/billingLabels';
import { buildBillingMonthDates } from '@/utils/dateKeys';
import { selectDetailTimeline, type DetailArtifacts } from '@/utils/ingestion/DetailAggregator';
import { selectBillingGroupDetails } from '@/utils/ingestion/DetailPagesAggregator';
import { getProductDisplayLabel, type ProductCategory } from '@/utils/productClassification';
import { PRODUCT_CATEGORY_ORDER } from '@/utils/productCosts';

import { BillingGroupDailyTable } from './billing-groups/BillingGroupDailyTable';
import { BillingGroupProductTable } from './billing-groups/BillingGroupProductTable';
import { BillingGroupSummaryTable } from './billing-groups/BillingGroupSummaryTable';
import { BillingGroupUsersTable } from './billing-groups/BillingGroupUsersTable';

const PRODUCT_CATEGORY_COLORS: Record<ProductCategory, string> = {
  'Copilot': dataVizColor('blue'),
  'Spark': dataVizColor('yellow'),
  'Coding Agent': dataVizColor('teal'),
  'Code Review': dataVizColor('purple'),
  'Code Quality': dataVizColor('green'),
  'Image Generation': dataVizColor('orange'),
};
interface BillingGroupDailyChartDatum {
  date: string;
  totalCredits: number;
  [product: string]: string | number;
}

export interface BillingGroupDetailsViewProps {
  /** Name of the selected group, e.g. an organization or a cost center. */
  groupName: string;
  /** Lowercase singular noun for the group, e.g. `organization`. */
  groupLabel: string;
  /** Lowercase plural noun used as the breadcrumb root, e.g. `organizations`. */
  groupsLabel: string;
  /** Prefix for the generated daily breakdown detail element ids. */
  detailIdPrefix: string;
  groupKind: 'organization' | 'costCenter';
  costLabels: BillingCostLabels;
  /** Renders a searchable per-user spend table for the group. */
  onBack: () => void;
}

export function BillingGroupDetailsView(props: BillingGroupDetailsViewProps) {
  const { detailPagesArtifacts, reportMonth } = useAnalysisContext();
  const data = useMemo(() => selectBillingGroupDetails(detailPagesArtifacts, props.groupKind, props.groupName),
    [detailPagesArtifacts, props.groupKind, props.groupName]);
  return <BillingGroupDetailsContent {...props} data={data} reportMonth={reportMonth} />;
}

export function BillingGroupDetailsContent({
  groupName,
  groupLabel,
  groupsLabel,
  detailIdPrefix,
  data,
  reportMonth,
  costLabels,
  onBack,
}: BillingGroupDetailsViewProps & { data: { details: DetailArtifacts }; reportMonth?: string }) {
  const { details } = data;
  const { productCosts, dailyRows, totals } = details;
  const dailyConsumption = useMemo(
    () => selectDetailTimeline(details, reportMonth).dailyConsumption,
    [details, reportMonth]
  );
  const userCount = details.userRows.filter((row) => row.appClientId === undefined).length;

  // Use daily activity: a product whose month nets to zero is absent from productCosts.
  const chartCategories = useMemo(() => {
    const active = new Set(dailyRows.flatMap(row => row.products.map(product => product.category)));
    return PRODUCT_CATEGORY_ORDER.filter(category => active.has(category));
  }, [dailyRows]);
  const productLabels = useMemo(() => chartCategories.map(getProductDisplayLabel), [chartCategories]);
  const productColors = useMemo(() => Object.fromEntries(
    chartCategories.map(category => [getProductDisplayLabel(category), PRODUCT_CATEGORY_COLORS[category]])
  ), [chartCategories]);

  const chartData = useMemo((): BillingGroupDailyChartDatum[] => {
    const byDate = new Map(dailyRows.map(row => [row.date, row]));
    return buildBillingMonthDates(reportMonth).map(date => {
      const row = byDate.get(date);
      const datum: BillingGroupDailyChartDatum = { date, totalCredits: row?.quantity ?? 0 };

      for (const label of productLabels) {
        datum[label] = 0;
      }
      for (const product of row?.products ?? []) {
        datum[product.label] = product.credits;
      }

      return datum;
    });
  }, [dailyRows, reportMonth, productLabels]);

  const showCosts = totals.gross > 0 || totals.net > 0;

  const handleCopyGroupName = async () => {
    try {
      await navigator.clipboard.writeText(groupName);
    } catch (error) {
      console.error(`Failed to copy ${groupLabel} to clipboard:`, error);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <nav aria-label="Breadcrumb">
          <ol className="flex items-center gap-2">
            <li>
              <button
                type="button"
                onClick={onBack}
                className="text-2xl font-semibold tracking-tight text-(--fgColor-accent) hover:underline rounded-sm"
              >
                {groupsLabel}
              </button>
            </li>
            <li aria-hidden="true" className="text-2xl font-semibold tracking-tight text-(--fgColor-muted)">/</li>
            <li>
              <button
                type="button"
                onClick={handleCopyGroupName}
                title={`Click to copy ${groupLabel}`}
                className="text-2xl font-semibold tracking-tight text-(--fgColor-default) hover:text-(--fgColor-accent) transition-colors duration-150 rounded-sm inline-flex items-center gap-2 group"
              >
                {groupName}
                <CopyIcon
                  size={16}
                  className="text-(--fgColor-muted) group-hover:text-(--fgColor-accent) transition-colors duration-150"
                />
              </button>
            </li>
          </ol>
        </nav>

        <p className="text-sm text-(--fgColor-muted) mt-1">
          {userCount} {userCount === 1 ? 'user' : 'users'}
        </p>
      </div>

      <BillingGroupSummaryTable groupName={groupName} totals={totals} costLabels={costLabels} />

      {dailyConsumption.length > 0 && (
        <section aria-labelledby={`${detailIdPrefix}-usd-consumption-title`} className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden min-h-[20rem]">
          <div className="px-5 py-4 border-b border-(--borderColor-default)">
            <h3 id={`${detailIdPrefix}-usd-consumption-title`} className="text-sm font-medium text-(--fgColor-default)">Daily Consumption (USD)</h3>
            <p className="text-xs text-(--fgColor-muted) mt-1">Included and additional usage by day in USD</p>
          </div>
          <div className="p-5">
            <div className="h-72 sm:h-96 2xl:h-[28rem] w-full">
              <DailyConsumptionChart data={dailyConsumption} />
            </div>
          </div>
        </section>
      )}

      <BillingGroupProductTable groupLabel={groupLabel} productCosts={productCosts} showCosts={showCosts} costLabels={costLabels} />

      <BillingGroupUsersTable groupLabel={groupLabel} userRows={details.userRows} showCosts={showCosts} costLabels={costLabels} />

      <section aria-labelledby="daily-product-consumption-title" className="overflow-hidden rounded-md border border-(--borderColor-default) bg-(--bgColor-default)">
        <div className="border-b border-(--borderColor-default) px-5 py-4">
          <h3 id="daily-product-consumption-title" className="text-sm font-medium text-(--fgColor-default)">Daily Consumption</h3>
          <p className="mt-1 text-xs text-(--fgColor-muted)">Daily ai credits stacked by product.</p>
        </div>
        <div className="p-5">
          {chartData.length > 0 ? (
            <div className="h-72 sm:h-96 w-full">
              <ModelDailyStackedChart
                data={chartData}
                models={productLabels}
                modelColors={productColors}
                valueUnitLabel="ai credits"
              />
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center text-sm text-(--fgColor-muted)">
              No data available
            </div>
          )}
        </div>
      </section>

      <BillingGroupDailyTable dailyRows={dailyRows} detailIdPrefix={detailIdPrefix} showCosts={showCosts} costLabels={costLabels} />
    </div>
  );
}
