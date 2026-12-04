'use client';

import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { bgColor, borderColor, fgColor } from '@/constants/primerTokens';
import type { TokenCounts } from '@/types/tokens';
import type { UserConsumption } from '@/types/consumption';
import { buildBillingMonthDates } from '@/utils/dateKeys';

import { chartTooltipContentStyle, chartTooltipItemStyle, chartTooltipLabelStyle, utcDateTickFormatter } from './charts/chartTooltipStyles';
import { SelectPanelDropdown } from './primitives/SelectPanelDropdown';
import { IMAGE_TOKEN_COLUMNS, TOKEN_COLUMNS, TokenValue } from './TokenValue';

function formatCredits(value: number | undefined): string {
  return value === undefined ? 'N/A' : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function UserConsumptionMetrics({ metrics, reportMonth }: {
  metrics: UserConsumption;
  reportMonth?: string;
}) {
  const [selectedModel, setSelectedModel] = useState('');
  const models = useMemo(() => [...metrics.creditsByModel.keys()].sort(), [metrics]);
  const effectiveModel = models.includes(selectedModel) ? selectedModel : '';
  const hasTokens = metrics.tokens?.hasAnyTokenData === true;
  const hasImageTokens = IMAGE_TOKEN_COLUMNS.some(({ field }) => (metrics.tokens?.totals.reportedRows[field] ?? 0) > 0);
  const tokenColumns = hasImageTokens ? [...TOKEN_COLUMNS, ...IMAGE_TOKEN_COLUMNS] : TOKEN_COLUMNS;
  const hasCredits = metrics.credits.quantity !== undefined;
  const modelRows = useMemo(() => [...metrics.creditsByModel.entries()]
    .sort(([leftName, left], [rightName, right]) =>
      (right.quantity ?? -1) - (left.quantity ?? -1) || leftName.localeCompare(rightName)), [metrics]);
  const trend = useMemo(() => {
    if (!metrics.tokens?.hasAnyTokenData) return [];
    return buildBillingMonthDates(reportMonth)
      .map(date => {
        const day = metrics.tokens?.byDay.get(date);
        const totals = effectiveModel ? day?.byModel.get(effectiveModel) : day?.totals;
        const point: { date: string } & Partial<Record<keyof TokenCounts, number | null>> = { date };
        const columns = hasImageTokens ? [...TOKEN_COLUMNS, ...IMAGE_TOKEN_COLUMNS] : TOKEN_COLUMNS;
        for (const { field } of columns) {
          point[field] = null;
          if (totals && totals.reportedRows[field] === totals.rowCount) {
            point[field] = totals[field] ?? null;
          }
        }
        return point;
      });
  }, [metrics, effectiveModel, reportMonth, hasImageTokens]);

  if (!hasTokens && !hasCredits) return null;

  return (
    <section aria-label="User consumption metrics" className="space-y-6">
      {hasTokens && (
        <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-(--borderColor-default) flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-medium text-(--fgColor-default)">Token Usage Over Time</h3>
              <p className="text-xs text-(--fgColor-muted) mt-1">
                Daily UTC counts by token type. {hasImageTokens && 'Image counts are shown separately and may overlap other types. '}
                Missing or partial counts are omitted.
              </p>
            </div>
            <SelectPanelDropdown
              label="Trend model"
              value={effectiveModel}
              onChange={setSelectedModel}
              className="max-w-full sm:max-w-64"
              filterLabel="Filter models"
              options={[
                { value: '', label: 'All models' },
                ...models.map((model) => ({ value: model, label: model })),
              ]}
            />
          </div>
          <div className="p-5">
            <div className="h-72 sm:h-80 w-full" role="img" aria-label={`Daily token usage for ${effectiveModel || 'all models'}; incomplete values are omitted`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} margin={{ top: 10, right: 15, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={borderColor.muted} />
                  <XAxis dataKey="date" tickFormatter={utcDateTickFormatter} tick={{ fill: fgColor.muted, fontSize: 12 }} />
                  <YAxis tick={{ fill: fgColor.muted, fontSize: 12 }} tickFormatter={value => Number(value).toLocaleString(undefined, { notation: 'compact' })} />
                  <Tooltip contentStyle={chartTooltipContentStyle} labelStyle={chartTooltipLabelStyle}
                    itemStyle={chartTooltipItemStyle} cursor={{ fill: bgColor.neutralMuted }}
                    labelFormatter={value => `${value} (UTC)`}
                    formatter={(value, name) => [Number(value).toLocaleString(), String(name)]} />
                  <Legend wrapperStyle={{ fontSize: 12 }} formatter={(value) => <span className="text-(--fgColor-default)">{value}</span>} />
                  {TOKEN_COLUMNS.map(({ field, label, color }) => (
                    <Bar key={field} dataKey={field} stackId="tokens"
                      name={label} fill={color} isAnimationActive={false} />
                  ))}
                  {hasImageTokens && IMAGE_TOKEN_COLUMNS.map(({ field, label, color }) => (
                    <Bar key={field} dataKey={field} name={label} fill={color} isAnimationActive={false} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
            {!trend.some(day => tokenColumns.some(({ field }) => typeof day[field] === 'number')) && (
              <p className="text-xs text-(--fgColor-muted)">No complete daily token counts are available for this selection.</p>
            )}
          </div>
        </div>
      )}

      <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-(--borderColor-default)">
          <h3 className="text-sm font-medium text-(--fgColor-default)">Model Consumption Breakdown</h3>
          <p className="text-xs text-(--fgColor-muted) mt-1">
            {hasCredits ? 'Ranked by reported AI Credits. ' : ''}
            Shares compare models within each column, not across token types. Missing counts are —; incomplete totals are marked partial.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full" aria-label="Model Consumption Breakdown">
            <thead><tr className="border-b border-(--borderColor-default)">
              <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-(--fgColor-muted) uppercase tracking-wider bg-(--bgColor-muted)">Model</th>
              {hasCredits && <th scope="col" className="px-5 py-3 text-right text-xs font-semibold text-(--fgColor-muted) uppercase tracking-wider bg-(--bgColor-muted) whitespace-nowrap">AI Credits</th>}
              {hasTokens && tokenColumns.map(({ field, label }) => (
                <th key={field} scope="col" className="px-5 py-3 text-right text-xs font-semibold text-(--fgColor-muted) uppercase tracking-wider bg-(--bgColor-muted) whitespace-nowrap">{label}</th>
              ))}
            </tr></thead>
            <tbody className="divide-y divide-(--borderColor-default)">
              {modelRows.map(([model, credits]) => (
                <tr key={model} className="hover:bg-(--bgColor-muted) transition-colors">
                  <th scope="row" className="px-5 py-3 text-sm font-medium text-(--fgColor-default) text-left">{model}</th>
                  {hasCredits && (
                    <td className="px-5 py-3 text-sm font-mono tabular-nums text-(--fgColor-muted) text-right whitespace-nowrap">
                      {credits.quantity === undefined ? '—' : <>
                        {formatCredits(credits.quantity)}
                        {metrics.credits.quantity !== undefined && metrics.credits.quantity > 0 && <span className="ml-1 text-xs">({(credits.quantity / metrics.credits.quantity * 100).toFixed(1)}%)</span>}
                        {credits.reportedRows < credits.rowCount && <span className="ml-1 text-xs">(partial)</span>}
                      </>}
                    </td>
                  )}
                  {hasTokens && tokenColumns.map(({ field }) => (
                    <td key={field} className="px-5 py-3 text-sm font-mono tabular-nums text-(--fgColor-muted) text-right whitespace-nowrap">
                      <TokenValue field={field} totals={metrics.tokens?.byModel.get(model)} overall={metrics.tokens?.totals} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
