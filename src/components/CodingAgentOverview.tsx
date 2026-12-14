'use client';

import React, { useState, useMemo } from 'react';
import { Button } from '@primer/react';

import { useAnalysisContext } from '@/context/AnalysisContext';
import { useIsMobile } from '@/hooks/useIsMobile';
import type { CodeReviewAnalysis, CodingAgentUser } from '@/types/csv';
import { getBillingCostLabels } from '@/utils/billingLabels';
import {
  buildDailyCodeReviewUsageFromArtifacts,
  buildDailyCodingAgentUsageFromArtifacts,
  buildAgentBillingRows,
} from '@/utils/ingestion';

import { AgentUsersTable, type AgentUsageTableRow } from './charts/AgentUsersTable';
import { CodingAgentUsageChart } from './charts/CodingAgentUsageChart';

interface CodingAgentOverviewProps {
  codingAgentUsers: CodingAgentUser[];
  totalUniqueUsers: number;
  adoptionRate: number;
  codeReviewAnalysis: CodeReviewAnalysis;
}

export function CodingAgentOverview({ 
  codingAgentUsers, 
  totalUniqueUsers,
  adoptionRate,
  codeReviewAnalysis
}: CodingAgentOverviewProps) {
  const isMobile = useIsMobile();
  const [showChart, setShowChart] = useState(true);
  const { billingPagesArtifacts, billingArtifacts, dailyBucketsArtifacts } = useAnalysisContext();
  const quantityColumnLabel = 'AI Credits';
  const valueUnitLabel = 'AI Credits';
  const costLabels = useMemo(() => getBillingCostLabels(), []);
   
  const dailyCodingAgentData = useMemo(() => {
    return dailyBucketsArtifacts
      ? buildDailyCodingAgentUsageFromArtifacts(dailyBucketsArtifacts)
      : [];
  }, [dailyBucketsArtifacts]);

  const dailyCodeReviewData = useMemo(() => {
    return dailyBucketsArtifacts
      ? buildDailyCodeReviewUsageFromArtifacts(dailyBucketsArtifacts)
      : [];
  }, [dailyBucketsArtifacts]);

  const codingAgentTableRows = useMemo<AgentUsageTableRow[]>(() => {
    return buildAgentBillingRows(billingPagesArtifacts.codingAgent);
  }, [billingPagesArtifacts]);

  const codeReviewTableRows = useMemo<AgentUsageTableRow[]>(() => {
    return buildAgentBillingRows(billingPagesArtifacts.codeReview);
  }, [billingPagesArtifacts]);
  const showCosts = billingArtifacts?.hasAnyBillingData ?? false;
  const hasCodingAgentApps = codingAgentTableRows.some((row) => row.appClientId !== undefined);
  const hasCodeReviewApps = codeReviewTableRows.some((row) => row.appClientId !== undefined);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-(--fgColor-default)">Copilot Cloud Agent Adoption</h2>
          <p className="text-sm text-(--fgColor-muted) mt-1">
            {adoptionRate.toFixed(0)}% adoption ({codingAgentUsers.length} of {totalUniqueUsers} users)
          </p>
        </div>
        <div className="flex gap-2">
          {isMobile && (
            <Button size="small" onClick={() => setShowChart(!showChart)}>
              {showChart ? 'Table' : 'Chart'}
            </Button>
          )}
        </div>
      </div>

      {/* Chart */}
      {(!isMobile || showChart) && dailyCodingAgentData.length > 0 && (
        <section className="overflow-hidden rounded-md border border-(--borderColor-default) bg-(--bgColor-default)">
          <div className="border-b border-(--borderColor-default) px-5 py-4">
            <h3 className="text-sm font-medium text-(--fgColor-default)">Usage Over Time</h3>
            <p className="mt-1 text-xs text-(--fgColor-muted)">
              Daily and cumulative {valueUnitLabel} usage
            </p>
          </div>
          <div className="p-5">
            <div className="h-56 sm:h-72">
              <CodingAgentUsageChart data={dailyCodingAgentData} valueUnitLabel={valueUnitLabel} />
            </div>
          </div>
        </section>
      )}

      {/* Users Table */}
      {(!isMobile || !showChart) && (
        <AgentUsersTable
          tableTitle={hasCodingAgentApps ? 'Agent Users and Apps' : 'Agent Users'}
          rows={codingAgentTableRows}
          showCosts={showCosts}
          quantityColumnLabel={quantityColumnLabel}
          costLabels={costLabels}
        />
      )}

      {/* Code Review Section */}
      {(codeReviewAnalysis.users.length > 0 || hasCodeReviewApps) && (
        <>
          <div className="pt-4">
            <h2 className="text-2xl font-semibold tracking-tight text-(--fgColor-default)">Copilot Code Review Agent Adoption</h2>
            <p className="text-sm text-(--fgColor-muted) mt-1">
              {codeReviewAnalysis.adoptionRate.toFixed(0)}% adoption ({codeReviewAnalysis.totalUsers} of {codeReviewAnalysis.totalUniqueUsers} users)
            </p>
          </div>

          {/* Code Review Chart */}
          {(!isMobile || showChart) && dailyCodeReviewData.length > 0 && (
            <section className="overflow-hidden rounded-md border border-(--borderColor-default) bg-(--bgColor-default)">
              <div className="border-b border-(--borderColor-default) px-5 py-4">
                <h3 className="text-sm font-medium text-(--fgColor-default)">Usage Over Time</h3>
                <p className="mt-1 text-xs text-(--fgColor-muted)">
                  Daily and cumulative {valueUnitLabel} usage
                </p>
              </div>
              <div className="p-5">
                <div className="h-56 sm:h-72">
                  <CodingAgentUsageChart data={dailyCodeReviewData} valueUnitLabel={valueUnitLabel} />
                </div>
              </div>
            </section>
          )}

          {/* Code Review Users Table */}
          {(!isMobile || !showChart) && (
            <AgentUsersTable
              tableTitle={hasCodeReviewApps ? 'Code Review Users and Apps' : 'Code Review Users'}
              rows={codeReviewTableRows}
              showCosts={showCosts}
              quantityColumnLabel={quantityColumnLabel}
              costLabels={costLabels}
            />
          )}
        </>
      )}
    </div>
  );
}
