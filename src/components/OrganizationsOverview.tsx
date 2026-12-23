'use client';

import { useMemo } from 'react';

import { BillingGroupDetailsView } from '@/components/BillingGroupDetailsView';
import { BillingGroupRow, BillingGroupTable, createDetailsColumn, useBillingGroupRows } from '@/components/BillingGroupTable';
import { useAnalysisContext } from '@/context/AnalysisContext';
import { useDetailSelection } from '@/navigation/ReportNavigation';
import { getBillingCostLabels } from '@/utils/billingLabels';

interface OrganizationRow extends BillingGroupRow {
  users: number;
}

export function OrganizationsOverview() {
  const { billingPagesArtifacts, billingArtifacts } = useAnalysisContext();
  const costLabels = useMemo(() => getBillingCostLabels(), []);
  const { selected: selectedOrganization, open: openOrganization, close: closeOrganization } = useDetailSelection('organizations', 'organization');

  const orgRows = useBillingGroupRows(billingPagesArtifacts.organizations, billingArtifacts?.orgTotals);

  const hasCosts = orgRows.some(r => r.gross > 0 || r.net > 0);

  if (selectedOrganization !== null) {
    return (
      <BillingGroupDetailsView
        groupName={selectedOrganization}
        groupLabel="organization"
        groupsLabel="organizations"
        detailIdPrefix="organization-daily-details"
        groupKind="organization"
        costLabels={costLabels}
        onBack={closeOrganization}
      />
    );
  }

  return (
    <BillingGroupTable<OrganizationRow>
      title="Organizations"
      singularLabel="organization"
      nameColumnLabel="Organization"
      rows={orgRows}
      hasCosts={hasCosts}
      detailIdPrefix="organization-details"
      grossColumnLabel={costLabels.gross}
      discountColumnLabel={costLabels.discount}
      netColumnLabel={costLabels.net}
      extraColumns={[
        {
          key: 'users',
          header: 'Users',
          kind: 'number',
          render: (row) => row.users.toLocaleString(),
        },
      ]}
      endColumns={[createDetailsColumn<OrganizationRow>(openOrganization)]}
    />
  );
}
