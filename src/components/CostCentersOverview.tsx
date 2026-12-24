'use client';

import { useMemo } from 'react';

import { BillingGroupDetailsView } from '@/components/BillingGroupDetailsView';
import { BillingGroupTable, createDetailsColumn, useBillingGroupRows } from '@/components/BillingGroupTable';
import { useAnalysisContext } from '@/context/AnalysisContext';
import { useDetailSelection } from '@/navigation/ReportNavigation';
import { getBillingCostLabels } from '@/utils/billingLabels';

export function CostCentersOverview() {
  const { billingPagesArtifacts, billingArtifacts } = useAnalysisContext();
  const costLabels = useMemo(() => getBillingCostLabels(), []);
  const { selected: selectedCostCenter, open: openCostCenter, close: closeCostCenter } = useDetailSelection('costCenters', 'costCenter');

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
        onBack={closeCostCenter}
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
      endColumns={[createDetailsColumn(openCostCenter)]}
    />
  );
}
