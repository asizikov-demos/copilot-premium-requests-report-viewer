'use client';

import React, { useMemo, useState } from 'react';

import { DailyConsumptionTable } from '@/components/DailyConsumptionTable';
import { useAnalysisContext } from '@/context/AnalysisContext';
import { ModelBucketDistributionCharts } from '@/components/charts/ModelBucketDistributionCharts';
import { ModelDailyStackedChart } from '@/components/charts/ModelDailyStackedChart';
import { paginateRows, TablePagination } from '@/components/primitives/TablePagination';
import { formatCurrency, formatDecimalQuantity } from '@/utils/formatters';
import { buildDailyModelUsageFromArtifacts } from '@/utils/ingestion/analytics';
import { generateModelColors } from '@/utils/modelColors';
import { isImageGenerationUsage } from '@/utils/productClassification';

interface TopAicModelRow {
  model: string;
  aicQuantity: number;
  aicGrossAmount?: number;
  share: number;
}

export function ModelUsageTrendsOverview() {
  const {
    usageArtifacts,
    dailyBucketsArtifacts,
    billingArtifacts,
    modelDailyArtifacts,
  } = useAnalysisContext();
  const [appPage, setAppPage] = useState(0);
  const appRows = useMemo(() => (
    [...(modelDailyArtifacts.appUsageByModel ?? [])].flatMap(([model, apps]) =>
      [...apps].map(([appClientId, usage]) => ({ model, appClientId, ...usage }))
    ).sort((left, right) => right.quantity - left.quantity)
  ), [modelDailyArtifacts.appUsageByModel]);
  const { pageItems: appPageRows, activePage: activeAppPage } = paginateRows(appRows, appPage);
  const { data, models } = useMemo(() => {
    if (!dailyBucketsArtifacts) {
      return { data: [], models: [] as string[] };
    }

    if (!usageArtifacts) {
      return { data: [], models: [] as string[] };
    }
    const raw = buildDailyModelUsageFromArtifacts(dailyBucketsArtifacts, usageArtifacts);
    return {
      data: raw,
      models: Object.keys(usageArtifacts.modelTotals).sort(),
    };
  }, [dailyBucketsArtifacts, usageArtifacts]);

  const modelColors: Record<string, string> = useMemo(() => {
    return generateModelColors(models);
  }, [models]);

  const topAicModelAnalysis = useMemo((): { rows: TopAicModelRow[]; topShare: number } => {
    const rows = Object.entries(usageArtifacts.modelTotals)
      .map(([model, credits]) => ({
        model,
        aicQuantity: credits,
        aicGrossAmount: billingArtifacts?.billingByModel.get(model)?.aicGrossAmount,
      }))
      .filter(row => row.aicQuantity > 0 || (row.aicGrossAmount ?? 0) > 0);

    const totalConsumption = rows.reduce((sum, row) => sum + row.aicQuantity, 0);

    const topRows = rows
      .sort((left, right) => {
        if (right.aicQuantity !== left.aicQuantity) {
          return right.aicQuantity - left.aicQuantity;
        }

        return left.model.localeCompare(right.model);
      })
      .slice(0, 3)
      .map((row) => {
        const imageGeneration = isImageGenerationUsage(row.model);
        const missingGross = imageGeneration && [...modelDailyArtifacts.commercialByDay.values()].some(day => {
          const totals = day.get(row.model);
          return totals !== undefined && totals.grossAmount === undefined;
        });
        return {
          ...row,
          aicGrossAmount: imageGeneration ? (missingGross ? undefined : row.aicGrossAmount) : row.aicGrossAmount ?? 0,
          share: totalConsumption > 0 ? (row.aicQuantity / totalConsumption) * 100 : 0,
        };
      });

    const topConsumption = topRows.reduce((sum, row) => sum + row.aicQuantity, 0);

    return {
      rows: topRows,
      topShare: totalConsumption > 0 ? (topConsumption / totalConsumption) * 100 : 0,
    };
  }, [usageArtifacts, billingArtifacts, modelDailyArtifacts.commercialByDay]);
  const { rows: topAicModelRows, topShare: topAicModelShare } = topAicModelAnalysis;

  return (
    <div className="w-full space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-(--fgColor-default)">Model Usage Trends</h2>
        <p className="text-sm text-(--fgColor-muted) mt-1">
          Daily stacked AI Credits by model (UTC)
        </p>
      </div>

      {topAicModelRows.length > 0 && (
        <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-(--borderColor-default)">
            <h3 className="text-sm font-medium text-(--fgColor-default)">Top AI Credits Models</h3>
            <p className="text-xs text-(--fgColor-muted) mt-0.5">Top 3 models by AI Credits consumed</p>
            <p className="text-sm text-(--fgColor-default) mt-3">
              Top 3 models drive <span className="font-semibold">{topAicModelShare.toFixed(1)}%</span> of total AI Credits consumption.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full" aria-label="Top AI Credits models">
              <thead>
                <tr className="border-b border-(--borderColor-default)">
                  <th className="px-5 py-3 text-left text-xs font-semibold text-(--fgColor-muted) uppercase tracking-wider bg-(--bgColor-muted)">Rank</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-(--fgColor-muted) uppercase tracking-wider bg-(--bgColor-muted)">Model</th>
                  <th className="px-5 py-3 text-right text-xs font-semibold text-(--fgColor-muted) uppercase tracking-wider bg-(--bgColor-muted) whitespace-nowrap">AI Credits</th>
                  <th className="px-5 py-3 text-right text-xs font-semibold text-(--fgColor-muted) uppercase tracking-wider bg-(--bgColor-muted) whitespace-nowrap">AI Credits Gross</th>
                  <th className="px-5 py-3 text-right text-xs font-semibold text-(--fgColor-muted) uppercase tracking-wider bg-(--bgColor-muted) whitespace-nowrap">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--borderColor-default)">
                {topAicModelRows.map((row, index) => (
                  <tr key={row.model} className="hover:bg-(--bgColor-muted) transition-colors">
                    <td className="px-5 py-3 text-sm font-mono text-(--fgColor-muted)">#{index + 1}</td>
                    <td className="px-5 py-3 text-sm font-medium text-(--fgColor-default)">{row.model}</td>
                    <td className="px-5 py-3 text-sm font-mono font-semibold text-(--fgColor-default) text-right">
                      {formatDecimalQuantity(row.aicQuantity)}
                    </td>
                    <td className="px-5 py-3 text-sm font-mono text-(--fgColor-muted) text-right">{row.aicGrossAmount === undefined ? '—' : formatCurrency(row.aicGrossAmount)}</td>
                    <td className="px-5 py-3 text-sm font-mono text-(--fgColor-muted) text-right">{row.share.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {appRows.length > 0 && (
        <section className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-(--borderColor-default)">
            <h3 className="text-sm font-medium text-(--fgColor-default)">GitHub App Usage by Model</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full" aria-label="GitHub App usage by model">
              <thead className="border-b border-(--borderColor-default) bg-(--bgColor-muted)">
                <tr>
                  <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-(--fgColor-muted)">App client ID</th>
                  <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-(--fgColor-muted)">Model</th>
                  <th scope="col" className="px-5 py-3 text-right text-xs font-semibold text-(--fgColor-muted)">AI Credits</th>
                  <th scope="col" className="px-5 py-3 text-right text-xs font-semibold text-(--fgColor-muted)">Net amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--borderColor-default)">
                {appPageRows.map(({ appClientId, model, quantity, net }) => (
                  <tr key={JSON.stringify([appClientId, model])} className="hover:bg-(--bgColor-muted) transition-colors">
                    <td className="px-5 py-3 text-sm font-mono text-(--fgColor-default)">{appClientId}</td>
                    <td className="px-5 py-3 text-sm text-(--fgColor-default)">{model}</td>
                    <td className="px-5 py-3 text-sm text-right font-mono tabular-nums">{formatDecimalQuantity(quantity)}</td>
                    <td className="px-5 py-3 text-sm text-right font-mono tabular-nums">{net === undefined ? '—' : formatCurrency(net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TablePagination ariaLabel="GitHub App model usage pagination" currentPage={activeAppPage} itemCount={appRows.length} onPageChange={setAppPage} />
        </section>
      )}

      <section aria-labelledby="model-usage-trends-chart-title" className="min-h-[20rem] overflow-hidden rounded-md border border-(--borderColor-default) bg-(--bgColor-default)">
        <div className="border-b border-(--borderColor-default) px-5 py-4">
          <h3 id="model-usage-trends-chart-title" className="text-sm font-medium text-(--fgColor-default)">Daily AI Credits by Model</h3>
          <p className="mt-1 text-xs text-(--fgColor-muted)">Stacked usage per UTC day</p>
        </div>
        <div className="p-5">
          {data.length === 0 || models.length === 0 ? (
            <p className="text-sm text-(--fgColor-muted)">No model usage data available for the selected period.</p>
          ) : (
            <div className="h-80 2xl:h-96">
              <ModelDailyStackedChart
                data={data}
                models={models}
                modelColors={modelColors}
                valueUnitLabel="AI Credits"
              />
            </div>
          )}
        </div>
      </section>

      <ModelBucketDistributionCharts buckets={modelDailyArtifacts.buckets} />

      {data.length > 0 && models.length > 0 && (
        <DailyConsumptionTable
          data={data}
          models={models}
          commercialByDay={modelDailyArtifacts.commercialByDay}
        />
      )}
    </div>
  );
}
