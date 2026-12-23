import { XIcon } from '@primer/octicons-react';
import { IconButton } from '@primer/react';

import { UsersConsumptionHeatmap, type UsersConsumptionHeatmapProps } from '@/components/charts/UsersConsumptionHeatmap';

function formatHeatmapAiCredits(value: number): string {
  return value.toLocaleString(undefined, {
    maximumFractionDigits: value >= 10 ? 1 : 2,
  });
}

interface UserConsumptionHeatmapCardProps {
  dailyCumulativeData: UsersConsumptionHeatmapProps['dailyCumulativeData'];
  chartUsers: string[];
  isMobile: boolean;
  onHideChart: () => void;
}

export function UserConsumptionHeatmapCard({
  dailyCumulativeData, chartUsers, isMobile, onHideChart,
}: UserConsumptionHeatmapCardProps) {
  const heatmapTitle = `User Consumption Density Over Time (${chartUsers.length} users)`;

  return (
    <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
      <div className="px-5 py-4 border-b border-(--borderColor-default)">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="text-sm font-medium text-(--fgColor-default)">
              AI Credits Consumption
            </h3>
            <p className="text-xs text-(--fgColor-muted) mt-0.5">
              Daily cumulative AI Credits usage
            </p>
          </div>
          {isMobile && (
            <IconButton
              icon={XIcon}
              variant="invisible"
              size="small"
              aria-label="Hide chart"
              onClick={onHideChart}
            />
          )}
        </div>
      </div>
      <div className="p-5">
        <div className="h-72 sm:h-96 2xl:h-[28rem] relative">
          <UsersConsumptionHeatmap
            dailyCumulativeData={dailyCumulativeData}
            users={chartUsers}
            title={heatmapTitle}
            formatValue={formatHeatmapAiCredits}
          />
        </div>
      </div>
    </div>
  );
}
