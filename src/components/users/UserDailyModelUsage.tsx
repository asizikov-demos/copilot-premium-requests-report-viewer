import { useMemo } from 'react';

import { UserDailyStackedChart, type UserDailyDatum } from '@/components/charts/UserDailyStackedChart';
import { utcDateLabelFormatter } from '@/components/charts/chartTooltipStyles';
import { generateModelColors } from '@/utils/modelColors';

interface TooltipEntry {
  dataKey: string;
  value: number;
  color: string;
}

interface TooltipProps {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
}

function UserDailyUsageTooltip({ active, payload, label }: TooltipProps) {
  if (active && payload && payload.length && label) {
    const formattedDate = utcDateLabelFormatter(label);

    const modelData = payload.filter(
      (entry: TooltipEntry) => entry.dataKey !== 'totalCumulative' && entry.value !== 0
    );
    const dailyTotal = modelData.reduce((sum: number, entry: TooltipEntry) => sum + entry.value, 0);

    return (
      <div className="bg-(--bgColor-default) p-3 border border-(--borderColor-default) rounded-md shadow-(--shadow-floating-small)">
        <p className="font-medium text-(--fgColor-default) mb-2">{formattedDate}</p>

        {modelData.length > 0 ? (
          <div className="mb-2">
            <p className="text-xs font-medium text-(--fgColor-muted) mb-1">Daily Usage</p>
            {modelData.map((entry: TooltipEntry, entryIndex: number) => (
              <p key={entryIndex} className="text-xs ml-2 text-(--fgColor-default)">
                <span aria-hidden="true" className="mr-1 inline-block h-2 w-2 rounded-sm" style={{ backgroundColor: entry.color }} />
                {entry.dataKey}: {entry.value.toFixed(1)} AI Credits
              </p>
            ))}
            <p className="text-xs font-semibold text-(--fgColor-default) ml-2 mt-1">
              Total: {dailyTotal.toFixed(1)} AI Credits
            </p>
          </div>
        ) : (
          <p className="text-xs text-(--fgColor-muted) mb-2">No AI Credits</p>
        )}
      </div>
    );
  }

  return null;
}

interface UserDailyModelUsageProps {
  userDailyData: UserDailyDatum[];
  userModels: string[];
}

export function UserDailyModelUsage({ userDailyData, userModels }: UserDailyModelUsageProps) {
  const modelColors = useMemo(() => generateModelColors(userModels), [userModels]);

  const modelUsageTotals = useMemo(() => {
    const totals: Record<string, number> = {};

    userDailyData.forEach((day) => {
      userModels.forEach((model) => {
        const value = day[model];
        if (typeof value === 'number') {
          totals[model] = (totals[model] || 0) + value;
        }
      });
    });

    return totals;
  }, [userDailyData, userModels]);

  const sortedModels = useMemo(
    () => [...userModels].sort((left, right) => (modelUsageTotals[right] || 0) - (modelUsageTotals[left] || 0)),
    [userModels, modelUsageTotals]
  );

  return (
    <section aria-labelledby="daily-model-usage-title" className="overflow-hidden rounded-md border border-(--borderColor-default) bg-(--bgColor-default)">
      <div className="border-b border-(--borderColor-default) px-5 py-4">
        <h3 id="daily-model-usage-title" className="text-sm font-medium text-(--fgColor-default)">Daily Model Usage</h3>
        <p className="mt-1 text-xs text-(--fgColor-muted)">
          Daily AI Credits by model
        </p>
      </div>

      <div className="p-5">
        {userDailyData.length > 0 ? (
          <>
            <div className="h-72 sm:h-96 2xl:h-[28rem] w-full">
              <UserDailyStackedChart
                data={userDailyData}
                models={userModels}
                modelColors={modelColors}
                tooltip={<UserDailyUsageTooltip />}
              />
            </div>

            {userModels.length > 0 && (
              <div className="border-t border-(--borderColor-default) pt-4 mt-4">
                <h4 className="text-xs font-semibold text-(--fgColor-muted) uppercase tracking-[0.05em] mb-2">Models Used</h4>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {sortedModels.map((model) => (
                    <div key={model} className="flex items-center gap-1.5">
                      <div
                        className="w-2 h-2 rounded-sm"
                        style={{ backgroundColor: modelColors[model] }}
                      />
                      <span className="text-xs text-(--fgColor-muted) truncate max-w-[140px]" title={model}>
                        {model.length > 18 ? `${model.substring(0, 18)}...` : model}
                      </span>
                      <span className="text-xs text-(--fgColor-muted) font-mono">
                        {modelUsageTotals[model]?.toFixed(1)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex items-center justify-center h-64 text-(--fgColor-muted) text-sm">
            No data available
          </div>
        )}
      </div>
    </section>
  );
}
