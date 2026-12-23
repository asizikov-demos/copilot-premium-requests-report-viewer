'use client';

import { useMemo, useState } from 'react';

import { BillingGroupDetailsView } from '@/components/BillingGroupDetailsView';
import { BillingGroupTable, createDetailsColumn, useBillingGroupRows } from '@/components/BillingGroupTable';
import { useAnalysisContext } from '@/context/AnalysisContext';
import { getBillingCostLabels } from '@/utils/billingLabels';

export function CostCentersOverview() {
  const { billingPagesArtifacts, billingArtifacts } = useAnalysisContext();
  const costLabels = useMemo(() => getBillingCostLabels(), []);
  const [selectedCostCenter, setSelectedCostCenter] = useState<string | null>(null);

  const costCenterRows = useBillingGroupRows(billingPagesArtifacts.costCenters, billingArtifacts?.costCenterTotals);

  const hasCosts = costCenterRows.some(r => r.gross > 0 || r.net > 0);

  if (selectedCostCenter !== null) {
    return (
      <BillingGroupDetailsView
        groupName={selectedCostCenter}
        groupLabel="cost center"
        groupsLabel="cost centers"
        detailIdPrefix="cost-center-daily-details"
        groupKind="costCenter"
        costLabels={costLabels}
        onBack={() => setSelectedCostCenter(null)}
      />
    );
  }

  return (
    <BillingGroupTable
      title="Cost Centers"
      singularLabel="cost center"
      nameColumnLabel="Cost Center"
      rows={costCenterRows}
      hasCosts={hasCosts}
      detailIdPrefix="cost-center-details"
      grossColumnLabel={costLabels.gross}
      discountColumnLabel={costLabels.discount}
      netColumnLabel={costLabels.net}
      endColumns={[createDetailsColumn(setSelectedCostCenter)]}
    />
  );
}
