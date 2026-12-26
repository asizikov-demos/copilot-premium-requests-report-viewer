'use client';

import { useId, useMemo } from 'react';

import { useAnalysisContext } from '@/context/AnalysisContext';
import { useOpenUserDetail } from '@/navigation/ReportNavigation';
import type { BillingUserTotals } from '@/utils/ingestion';
import { getEffectiveAicQuantity } from '@/utils/aicFields';
import { formatDecimalQuantity, formatPercentageOneDecimal } from '@/utils/formatters';

import { UsersAicDistributionChart } from './charts/UsersAicDistributionChart';
import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader, TableRow, TableRowHeader } from './primitives/Table';
import { UserDetailButton } from './users/UserDetailButton';

interface RankedAicUser {
  user: string;
  userKey?: string;
  userId?: string;
  appClientId?: string;
  aiCredits: number;
  shareOfTotal: number;
}

interface AicConcentrationRow {
  concentration: string;
  users: number;
  shareOfAicCredits: number;
  aiCredits: number;
}

function buildRankedAicUsers(users: BillingUserTotals[]): RankedAicUser[] {
  const getQuantity = (user: BillingUserTotals) =>
    user.appClientId === undefined ? getEffectiveAicQuantity(user.aicQuantity, user.gross) : user.quantity;
  const totalAiCredits = users.reduce((sum, user) => sum + getQuantity(user), 0);

  return users
    .map((user) => {
      const aiCredits = getQuantity(user);

      return {
        user: user.user,
        userKey: user.userKey,
        userId: user.userId,
        appClientId: user.appClientId,
        aiCredits,
        shareOfTotal: totalAiCredits > 0 ? (aiCredits / totalAiCredits) * 100 : 0,
      };
    })
    .filter((user) => user.aiCredits > 0)
    .sort((a, b) => b.aiCredits - a.aiCredits);
}

function summarizeTopUsers(
  concentration: string,
  rankedUsers: RankedAicUser[],
  requestedUserCount: number
): AicConcentrationRow {
  const users = rankedUsers.slice(0, Math.min(requestedUserCount, rankedUsers.length));
  const aiCredits = users.reduce((sum, user) => sum + user.aiCredits, 0);
  const shareOfAicCredits = users.reduce((sum, user) => sum + user.shareOfTotal, 0);

  return {
    concentration,
    users: users.length,
    shareOfAicCredits,
    aiCredits,
  };
}

function buildAicConcentrationRows(rankedUsers: RankedAicUser[]): AicConcentrationRow[] {
  if (rankedUsers.length === 0) {
    return [];
  }

  const topTenPercentUserCount = Math.max(1, Math.ceil(rankedUsers.length * 0.1));

  return [
    summarizeTopUsers('Top user', rankedUsers, 1),
    summarizeTopUsers('Top 5 users', rankedUsers, 5),
    summarizeTopUsers('Top 10%', rankedUsers, topTenPercentUserCount),
  ];
}

export function AiUsageOverview() {
  const openUser = useOpenUserDetail();
  const concentrationId = useId();
  const topConsumersId = useId();
  const { billingArtifacts } = useAnalysisContext();
  const hasApps = billingArtifacts?.users.some((user) => user.appClientId !== undefined) ?? false;
  const signedInUsers = useMemo(
    () => billingArtifacts?.users.filter((user) => user.appClientId === undefined) ?? [],
    [billingArtifacts?.users]
  );
  const rankedUsers = useMemo(
    () => buildRankedAicUsers(billingArtifacts?.users ?? []),
    [billingArtifacts?.users]
  );
  const concentrationRows = useMemo(
    () => buildAicConcentrationRows(rankedUsers.filter((user) => user.appClientId === undefined)),
    [rankedUsers]
  );
  const topSpendDriverUsers = useMemo(
    () => rankedUsers.slice(0, 10),
    [rankedUsers]
  );

  if (!billingArtifacts?.hasAnyAicData) {
    return (
      <div className="w-full space-y-6">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-(--fgColor-default)">AI Usage</h2>
          <p className="text-sm text-(--fgColor-muted) mt-1">
            AI Credits data is not available for the selected report.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-(--fgColor-default)">AI Usage</h2>
        <p className="text-sm text-(--fgColor-muted) mt-1">
          AI Credits consumption patterns across {hasApps ? 'users and GitHub Apps' : 'users'}, including credit volume and gross usage.
        </p>
      </div>

      <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-(--borderColor-default)">
          <h3 className="text-sm font-medium text-(--fgColor-default)">AI Credits Group Heatmap</h3>
          <p className="text-xs text-(--fgColor-muted) mt-0.5">
            Consumption groups compared by user population and AI Credits concentration
          </p>
        </div>
        <div className="p-5">
          <UsersAicDistributionChart users={signedInUsers} />
        </div>
      </div>

      <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-(--borderColor-default)">
          <h3 id={concentrationId} className="text-sm font-medium text-(--fgColor-default)">AI Credits Concentration</h3>
          <p className="text-xs text-(--fgColor-muted) mt-0.5">
            Share of consumed AI Credits concentrated among the highest-consuming users{hasApps ? ' (including app usage in total credits)' : ''}
          </p>
        </div>
        <Table aria-labelledby={concentrationId}>
          <TableHead>
            <TableRow>
              <TableHeader>
                Concentration
              </TableHeader>
              <TableHeader kind="number">
                Users
              </TableHeader>
              <TableHeader kind="number">
                Share of AI Credits
              </TableHeader>
              <TableHeader kind="number">
                AI Credits
              </TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {concentrationRows.length > 0 ? (
              concentrationRows.map((row) => (
                <TableRow key={row.concentration}>
                  <TableRowHeader>
                    {row.concentration}
                  </TableRowHeader>
                  <TableCell kind="number">
                    {row.users.toLocaleString()}
                  </TableCell>
                  <TableCell kind="number">
                    {formatPercentageOneDecimal(row.shareOfAicCredits)}
                  </TableCell>
                  <TableCell kind="number" className="font-semibold text-(--fgColor-default)">
                    {formatDecimalQuantity(row.aiCredits)}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableEmptyRow columnCount={4}>
                No AI Credits consumption is available for the current users
              </TableEmptyRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-(--borderColor-default)">
          <h3 id={topConsumersId} className="text-sm font-medium text-(--fgColor-default)">Top AI Credit Consumers</h3>
          <p className="text-xs text-(--fgColor-muted) mt-0.5">
            Top 10 {hasApps ? 'users and apps' : 'users'} ranked by AI Credits consumption
          </p>
        </div>
        <Table aria-labelledby={topConsumersId}>
          <TableHead>
            <TableRow>
              <TableHeader className="w-16">
                Rank
              </TableHeader>
              <TableHeader>
                {hasApps ? 'User / app' : 'Username'}
              </TableHeader>
              <TableHeader kind="number">
                AI Credits
              </TableHeader>
              <TableHeader kind="number">
                Share
              </TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {topSpendDriverUsers.length > 0 ? (
              topSpendDriverUsers.map((user, index) => (
                <TableRow key={user.userKey ?? user.user}>
                  <TableCell className="w-16 font-mono tabular-nums">
                    {index + 1}
                  </TableCell>
                  <TableRowHeader>
                    <UserDetailButton account={user} onSelectUser={openUser} />
                    {user.userId && <span className="ml-2 text-xs font-normal text-(--fgColor-muted)">ID: {user.userId}</span>}
                  </TableRowHeader>
                  <TableCell kind="number" className="font-semibold text-(--fgColor-default)">
                    {formatDecimalQuantity(user.aiCredits)}
                  </TableCell>
                  <TableCell kind="number">
                    {formatPercentageOneDecimal(user.shareOfTotal)}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableEmptyRow columnCount={4}>
                No AI Credits consumption is available for the current users
              </TableEmptyRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
