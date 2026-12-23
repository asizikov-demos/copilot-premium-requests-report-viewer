import { useMemo } from 'react';

import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/primitives/Table';
import type { UserSummary } from '@/utils/analytics';
import { getQuotaTier } from '@/utils/analytics/quota';
import { getUserQuota, type QuotaArtifacts } from '@/utils/ingestion';

function formatUserCount(count: number): string {
  return `${count} ${count === 1 ? 'user' : 'users'}`;
}

interface CopilotPlanSummaryProps {
  userData: UserSummary[];
  quotaArtifacts: QuotaArtifacts;
}

export function CopilotPlanSummary({ userData, quotaArtifacts }: CopilotPlanSummaryProps) {
  const planSummary = useMemo(() => {
    let accessUsers = 0;
    let businessUsers = 0;
    let enterpriseUsers = 0;
    let totalUsers = 0;

    for (const user of userData) {
      if (user.appClientId !== undefined) continue;
      totalUsers++;
      const quota = getUserQuota(quotaArtifacts, user.userKey ?? user.user);
      const tier = getQuotaTier(quota);
      if (tier === 'access') {
        accessUsers += 1;
      } else if (tier === 'business') {
        businessUsers += 1;
      } else if (tier === 'enterprise') {
        enterpriseUsers += 1;
      }
    }

    return {
      accessUsers,
      businessUsers,
      enterpriseUsers,
      otherUsers: totalUsers - accessUsers - businessUsers - enterpriseUsers,
      totalUsers,
    };
  }, [quotaArtifacts, userData]);

  return (
    <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
      <Table aria-label="Copilot plan summary">
        <TableHead>
          <TableRow>
            <TableHeader>Plan</TableHeader>
            <TableHeader kind="number">Users</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {planSummary.accessUsers > 0 && (
            <TableRow>
              <TableRowHeader>Copilot access</TableRowHeader>
              <TableCell kind="number">{formatUserCount(planSummary.accessUsers)}</TableCell>
            </TableRow>
          )}
          <TableRow>
            <TableRowHeader>Copilot Business</TableRowHeader>
            <TableCell kind="number">{formatUserCount(planSummary.businessUsers)}</TableCell>
          </TableRow>
          <TableRow>
            <TableRowHeader>Copilot Enterprise</TableRowHeader>
            <TableCell kind="number">{formatUserCount(planSummary.enterpriseUsers)}</TableCell>
          </TableRow>
          <TableRow>
            <TableRowHeader>Others</TableRowHeader>
            <TableCell kind="number">{formatUserCount(planSummary.otherUsers)}</TableCell>
          </TableRow>
        </TableBody>
        <TableFoot>
          <TableRow>
            <TableRowHeader>Total</TableRowHeader>
            <TableCell kind="number">{formatUserCount(planSummary.totalUsers)}</TableCell>
          </TableRow>
        </TableFoot>
      </Table>
    </div>
  );
}
