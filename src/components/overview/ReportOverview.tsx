import { useId, useMemo } from 'react';

import { PRICING } from '@/constants/pricing';
import { useAnalysisContext } from '@/context/AnalysisContext';
import { getBillingCostLabels } from '@/utils/billingLabels';
import { aggregateAutoModeSavings } from '@/utils/autoModeSavings';
import { aggregateDailyConsumption } from '@/utils/dailyConsumption';
import { formatCurrency, formatDecimalQuantity } from '@/utils/formatters';
import { getModelColor } from '@/utils/modelColors';
import { aggregateProductCosts } from '@/utils/productCosts';

import { DailyConsumptionChart } from '../charts/DailyConsumptionChart';
import { ModelCreditsTreemap } from '../charts/ModelCreditsTreemap';
import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeader, TableRow, TableRowHeader } from '../primitives/Table';
import { TablePagination } from '../primitives/TablePagination';

interface ModelDetailsRow {
  model: string;
  credits: number;
  gross: number;
  discount: number;
  net: number;
}

const MODEL_DETAILS_PAGE_SIZE = 20;

export interface OverviewModelPageState {
  report: ReturnType<typeof useAnalysisContext>['modelDailyArtifacts'];
  usage: ReturnType<typeof useAnalysisContext>['usageArtifacts'];
  billing: ReturnType<typeof useAnalysisContext>['billingArtifacts'];
  page: number;
}

interface ReportOverviewProps {
  modelPageState: OverviewModelPageState | null;
  onModelPageChange: (state: OverviewModelPageState) => void;
}

export function ReportOverview({ modelPageState, onModelPageChange }: ReportOverviewProps) {
  const costPerProductId = useId();
  const autoModeSavingsId = useId();
  const modelDetailsId = useId();
  const { analysis, billingArtifacts, modelDailyArtifacts, reportMonth, usageArtifacts } = useAnalysisContext();
  const costLabels = getBillingCostLabels();
  const unitCostLabel = `1 AI Credit = ${formatCurrency(PRICING.AI_CREDIT_USD_VALUE)}`;

  const costMetricsAvailable = billingArtifacts?.hasAnyBillingData === true;
  const aggregatedCosts = costMetricsAvailable && billingArtifacts ? billingArtifacts.totals : null;

  const modelRows = useMemo<ModelDetailsRow[]>(() => {
    return [...modelDailyArtifacts.models].map(model => {
      const credits = usageArtifacts.modelTotals[model];
      const totals = billingArtifacts?.billingByModel.get(model);
      return {
        model,
        credits,
        gross: totals?.gross ?? 0,
        discount: totals?.discount ?? 0,
        net: totals?.net ?? 0,
      };
    }).sort((left, right) => right.credits - left.credits);
  }, [usageArtifacts, billingArtifacts, modelDailyArtifacts]);
  // Keep the selected page on view changes, but not when the report data changes.
  const modelPage = modelPageState?.report === modelDailyArtifacts
    && modelPageState.usage === usageArtifacts && modelPageState.billing === billingArtifacts
    ? modelPageState.page : 0;
  const modelPageCount = Math.ceil(modelRows.length / MODEL_DETAILS_PAGE_SIZE);
  const activeModelPage = Math.min(modelPage, Math.max(modelPageCount - 1, 0));
  const visibleModelRows = modelRows.slice(
    activeModelPage * MODEL_DETAILS_PAGE_SIZE,
    (activeModelPage + 1) * MODEL_DETAILS_PAGE_SIZE
  );

  const hasModelCosts = modelRows.some(
    (row) => row.gross > 0 || row.discount > 0 || row.net > 0
  );
  const modelChartData = useMemo(() => (
    modelRows.map((item) => ({
      fullModel: item.model,
      credits: item.credits,
    }))
  ), [modelRows]);
  const modelChartTotal = modelRows.reduce((sum, model) => sum + model.credits, 0);
  const modelChartTotalDisplay = formatDecimalQuantity(modelChartTotal);

  const productCosts = useMemo(() => aggregateProductCosts(modelDailyArtifacts.productCosts), [modelDailyArtifacts]);
  const dailyConsumption = useMemo(
    () => aggregateDailyConsumption(modelDailyArtifacts.dailyConsumption, reportMonth),
    [modelDailyArtifacts, reportMonth]
  );
  const showProductCosts = costMetricsAvailable;
  const autoModeSavingsRows = useMemo(
    () => aggregateAutoModeSavings(modelDailyArtifacts.autoModeSavings),
    [modelDailyArtifacts]
  );
  const autoModeSavingsTotal = useMemo(() => {
    return autoModeSavingsRows.reduce(
      (total, row) => ({
        quantity: total.quantity + row.quantity,
        costBeforeAuto: total.costBeforeAuto + row.costBeforeAuto,
        savings: total.savings + row.savings,
      }),
      { quantity: 0, costBeforeAuto: 0, savings: 0 }
    );
  }, [autoModeSavingsRows]);

  return (
    <div className="space-y-6">
      {/* Current Billing + Licenses row */}
      {costMetricsAvailable && aggregatedCosts && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 opacity-0 animate-fade-in-up" style={{ animationDelay: '50ms' }}>
          {/* Current Billing */}
          <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md p-5">
            <p className="text-xs font-bold text-(--fgColor-muted) uppercase tracking-wider text-center mb-3">Current Billing</p>
            <p className="text-3xl font-bold text-(--fgColor-default) text-center">
              {formatCurrency(aggregatedCosts.net)}
            </p>
            <p className="text-sm text-(--fgColor-muted) text-center mt-1">
              {modelChartTotalDisplay} AI Credits
            </p>
            <p className="text-xs text-(--fgColor-muted) text-center mt-0.5">
              {unitCostLabel}
            </p>
            <div className="mt-4 pt-4 border-t border-(--borderColor-default) space-y-2 text-sm" aria-label="billing-summary">
              <div className="flex justify-between">
                <span className="text-(--fgColor-muted)">Gross cost</span>
                <span className="font-mono font-medium text-(--fgColor-default)">
                  {formatCurrency(aggregatedCosts.gross)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-(--fgColor-muted)">{costLabels.discountSummary}</span>
                <span className="font-mono font-medium text-(--fgColor-default)">
                  &minus;{formatCurrency(aggregatedCosts.discount)}
                </span>
              </div>
              <div className="flex justify-between pt-2 mt-2 border-t-2 border-(--borderColor-default)">
                <span className="text-(--fgColor-default) font-bold">{costLabels.netSummary}</span>
                <span className="font-mono font-bold text-(--fgColor-default)">
                  {formatCurrency(aggregatedCosts.net)}
                </span>
              </div>
            </div>
          </div>

          {/* Licenses */}
          <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md p-5">
            <p className="text-xs font-bold text-(--fgColor-muted) uppercase tracking-wider text-center mb-3">Licenses</p>
            <p className="text-3xl font-bold text-(--fgColor-default) text-center">
              {analysis.totalUniqueUsers}
            </p>
            <p className="text-sm text-(--fgColor-muted) text-center mt-1">total users</p>
            <div className="mt-4 pt-4 border-t border-(--borderColor-default) space-y-2 text-sm">
              {analysis.quotaBreakdown.access.length > 0 && (
                <div className="flex justify-between">
                  <span className="text-(--fgColor-muted)">Copilot access</span>
                  <span className="font-mono font-medium text-(--fgColor-default)">{analysis.quotaBreakdown.access.length}</span>
                </div>
              )}
              {analysis.quotaBreakdown.enterprise.length > 0 && (
                <div className="flex justify-between">
                  <span className="text-(--fgColor-muted)">Copilot Enterprise</span>
                  <span className="font-mono font-medium text-(--fgColor-default)">{analysis.quotaBreakdown.enterprise.length}</span>
                </div>
              )}
              {analysis.quotaBreakdown.business.length > 0 && (
                <div className="flex justify-between">
                  <span className="text-(--fgColor-muted)">Copilot Business</span>
                  <span className="font-mono font-medium text-(--fgColor-default)">{analysis.quotaBreakdown.business.length}</span>
                </div>
              )}
              {analysis.quotaBreakdown.unknown.length > 0 && (
                <div className="flex justify-between">
                  <span className="text-(--fgColor-muted)">Unknown</span>
                  <span className="font-mono font-medium text-(--fgColor-default)">{analysis.quotaBreakdown.unknown.length}</span>
                </div>
              )}
            </div>
          </div>

        </div>
      )}

      {/* Cost per Product */}
      {productCosts.length > 0 && (
        <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden opacity-0 animate-fade-in-up" style={{ animationDelay: '100ms' }}>
          <div className="px-5 py-4 border-b border-(--borderColor-default)">
            <h3 id={costPerProductId} className="text-lg font-semibold text-(--fgColor-default)">Cost per Product</h3>
          </div>
          <Table aria-labelledby={costPerProductId}>
            <TableHead>
              <TableRow>
                <TableHeader>Product</TableHeader>
                <TableHeader kind="number">AI Credits</TableHeader>
                {showProductCosts && (
                  <>
                    <TableHeader kind="number">Gross</TableHeader>
                    <TableHeader kind="number">{costLabels.discount}</TableHeader>
                    <TableHeader kind="number">{costLabels.net}</TableHeader>
                  </>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {productCosts.map((product) => (
                <TableRow key={product.label}>
                  <TableRowHeader>{product.label}</TableRowHeader>
                  <TableCell kind="number">
                    {formatDecimalQuantity(product.credits)}
                  </TableCell>
                  {showProductCosts && (
                    <>
                      <TableCell kind="number">{formatCurrency(product.gross)}</TableCell>
                      <TableCell kind="number" className="text-(--fgColor-success)">-{formatCurrency(product.discount)}</TableCell>
                      <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatCurrency(product.net)}</TableCell>
                    </>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {costMetricsAvailable && dailyConsumption.length > 0 && (
        <section aria-labelledby="daily-consumption-title" className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden min-h-[20rem]">
          <div className="px-5 py-4 border-b border-(--borderColor-default)">
            <h3 id="daily-consumption-title" className="text-lg font-semibold text-(--fgColor-default)">Daily Consumption</h3>
            <p className="text-sm text-(--fgColor-muted) mt-0.5">Included and additional usage by day in USD</p>
          </div>
          <div className="p-5">
            <div className="h-72 sm:h-96 2xl:h-[28rem] w-full">
              <DailyConsumptionChart data={dailyConsumption} />
            </div>
          </div>
        </section>
      )}

      {autoModeSavingsRows.length > 0 && costMetricsAvailable && (
        <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden opacity-0 animate-fade-in-up" style={{ animationDelay: '150ms' }}>
          <div className="px-5 py-4 border-b border-(--borderColor-default)">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 id={autoModeSavingsId} className="text-lg font-semibold text-(--fgColor-default)">Auto Mode Savings</h3>
                <p className="text-sm text-(--fgColor-muted) mt-0.5">
                  Savings compare billed cost with the cost before Auto Mode&apos;s {PRICING.AUTO_MODE_DISCOUNT_RATE * 100}% AI Credits discount.
                </p>
              </div>
              <span className="text-sm font-semibold text-(--fgColor-success)">
                {formatCurrency(autoModeSavingsTotal.savings)} saved
              </span>
            </div>
          </div>
          <Table aria-labelledby={autoModeSavingsId}>
            <TableHead>
              <TableRow>
                <TableHeader>Model</TableHeader>
                <TableHeader kind="number">AI Credits</TableHeader>
                <TableHeader kind="number">Cost Before Auto</TableHeader>
                <TableHeader kind="number">Savings</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {autoModeSavingsRows.map((item) => (
                <TableRow key={item.model}>
                  <TableRowHeader>{item.model}</TableRowHeader>
                  <TableCell kind="number">{formatDecimalQuantity(item.quantity)}</TableCell>
                  <TableCell kind="number">{formatCurrency(item.costBeforeAuto)}</TableCell>
                  <TableCell kind="number" className="font-semibold text-(--fgColor-success)">{formatCurrency(item.savings)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFoot>
              <TableRow>
                <TableRowHeader>Total</TableRowHeader>
                <TableCell kind="number">{formatDecimalQuantity(autoModeSavingsTotal.quantity)}</TableCell>
                <TableCell kind="number">{formatCurrency(autoModeSavingsTotal.costBeforeAuto)}</TableCell>
                <TableCell kind="number" className="text-(--fgColor-success)">{formatCurrency(autoModeSavingsTotal.savings)}</TableCell>
              </TableRow>
            </TableFoot>
          </Table>
        </div>
      )}

      <div className="overflow-hidden rounded-md border border-(--borderColor-default) bg-(--bgColor-default) opacity-0 animate-scale-in" style={{ animationDelay: '200ms' }}>
        <div className="border-b border-(--borderColor-default) px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold text-(--fgColor-default)">AI Credits by Model</h3>
            <span className="text-xs text-(--fgColor-muted) font-medium">Total: {modelChartTotalDisplay} AI Credits</span>
          </div>
          <p className="mt-1 text-xs text-(--fgColor-muted)">
            Tile area represents each model&apos;s share of AI Credits. Hover or focus a tile for exact usage.
          </p>
        </div>
        <div className="p-6">
          <ModelCreditsTreemap data={modelChartData} />
        </div>
      </div>

      <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden opacity-0 animate-fade-in-up" style={{ animationDelay: '300ms' }}>
        <div className="px-5 py-4 border-b border-(--borderColor-default)">
          <h3 id={modelDetailsId} className="text-lg font-semibold text-(--fgColor-default)">Model Details</h3>
        </div>
        <Table aria-labelledby={modelDetailsId}>
          <TableHead>
            <TableRow>
              <TableHeader>Model</TableHeader>
              <TableHeader kind="number">AI Credits</TableHeader>
              {hasModelCosts && (
                <>
                  <TableHeader kind="number">{costLabels.gross}</TableHeader>
                  <TableHeader kind="number">{costLabels.discount}</TableHeader>
                  <TableHeader kind="number">{costLabels.net}</TableHeader>
                </>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {visibleModelRows.map((item) => {
              return (
                <TableRow key={item.model}>
                  <TableRowHeader>
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getModelColor(item.model) }}></div>
                      {item.model}
                    </div>
                  </TableRowHeader>
                  <TableCell kind="number">
                    {formatDecimalQuantity(item.credits)}
                  </TableCell>
                  {hasModelCosts && (
                    <>
                      <TableCell kind="number">
                        {formatCurrency(item.gross)}
                      </TableCell>
                      <TableCell kind="number" className="text-(--fgColor-success)">
                        -{formatCurrency(item.discount)}
                      </TableCell>
                      <TableCell kind="number" className="font-semibold text-(--fgColor-default)">
                        {formatCurrency(item.net)}
                      </TableCell>
                    </>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <TablePagination
          ariaLabel="Model details pagination"
          currentPage={activeModelPage}
          itemCount={modelRows.length}
          pageSize={MODEL_DETAILS_PAGE_SIZE}
          onPageChange={(page) => onModelPageChange({ report: modelDailyArtifacts, usage: usageArtifacts, billing: billingArtifacts, page })}
        />
      </div>
    </div>
  );
}
