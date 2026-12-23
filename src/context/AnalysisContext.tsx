'use client';

import React, { createContext, useContext, useMemo, useState, ReactNode } from 'react';

import { useArtifactAnalysis } from '@/hooks/useArtifactAnalysis';
import type { DetailPagesArtifacts } from '@/utils/ingestion/DetailPagesAggregator';
import type {
  IngestionResult,
  QuotaArtifacts,
  UsageArtifacts,
  DailyBucketsArtifacts,
  FeatureUsageArtifacts,
  BillingArtifacts,
  TokenArtifacts,
  ModelDailyArtifacts,
  BillingPagesArtifacts,
} from '@/utils/ingestion';
import { requireReportOutputs } from '@/utils/ingestion/reportOutputs';

// Types
type ViewType = 'overview' | 'users' | 'costCenters' | 'organizations' | 'codingAgent' | 'insights' | 'modelTrends' | 'aiUsage';

interface AnalysisProviderProps {
  ingestionResult: IngestionResult;
  filename: string;
  onReset: () => void;
  children: ReactNode;
}

interface AnalysisContextValue {
  detailPagesArtifacts: DetailPagesArtifacts;
  modelDailyArtifacts: ModelDailyArtifacts;
  reportHasOrganizations: boolean;
  reportHasCostCenters: boolean;
  // Aggregator outputs (new architecture)
  quotaArtifacts: QuotaArtifacts;
  usageArtifacts: UsageArtifacts;
  dailyBucketsArtifacts: DailyBucketsArtifacts;
  featureUsageArtifacts: FeatureUsageArtifacts;
  billingArtifacts?: BillingArtifacts; // new billing summary artifacts
  billingPagesArtifacts: BillingPagesArtifacts;
  tokenArtifacts?: TokenArtifacts | null;
  
  analysis: ReturnType<typeof useArtifactAnalysis>['analysis'];
  userData: ReturnType<typeof useArtifactAnalysis>['userData'];
  allModels: string[];
  dailyCumulativeData: ReturnType<typeof useArtifactAnalysis>['dailyCumulativeData'];
  codingAgentAnalysis: ReturnType<typeof useArtifactAnalysis>['codingAgentAnalysis'];
  codeReviewAnalysis: ReturnType<typeof useArtifactAnalysis>['codeReviewAnalysis'];

  reportMonth?: string;

  // UI state
  view: ViewType;
  setView: (v: ViewType) => void;

  // Derived UI helpers
  isDetailViewActive: boolean;

  // Misc
  filename: string;
  onReset: () => void;
}

// Exporting the raw context as well (in addition to hook) enables optional consumption
// in components that want to gracefully fallback when provider is absent in tests.
export const AnalysisContext = createContext<AnalysisContextValue | null>(null);

export function AnalysisProvider({ ingestionResult, filename, onReset, children }: AnalysisProviderProps) {
  // Local UI state that was previously in DataAnalysis
  const [view, setView] = useState<ViewType>('overview');

  // Extract aggregator outputs
  const artifacts = useMemo(() => {
    const outputs = requireReportOutputs(ingestionResult.outputs);
    return {
      detailPagesArtifacts: outputs.detailPages,
      billingPagesArtifacts: outputs.billingPages,
      quotaArtifacts: outputs.quota,
      usageArtifacts: outputs.usage,
      dailyBucketsArtifacts: outputs.dailyBuckets,
      featureUsageArtifacts: outputs.featureUsage,
      tokenArtifacts: outputs.tokens,
      billingArtifacts: outputs.billing ?? undefined,
      modelDailyArtifacts: outputs.modelDaily,
    };
  }, [ingestionResult]);

  const reportMonth = artifacts.dailyBucketsArtifacts.dateRange?.min.slice(0, 7);

  const {
    analysis,
    userData,
    allModels,
    dailyCumulativeData,
    codingAgentAnalysis,
    codeReviewAnalysis,
  } = useArtifactAnalysis({
    usageArtifacts: artifacts.usageArtifacts,
    quotaArtifacts: artifacts.quotaArtifacts,
    dailyBucketsArtifacts: artifacts.dailyBucketsArtifacts
  });

  const isDetailViewActive = view !== 'overview';

  const value: AnalysisContextValue = {
    ...artifacts,
    reportHasOrganizations: artifacts.modelDailyArtifacts.hasOrganizations,
    reportHasCostCenters: artifacts.modelDailyArtifacts.hasCostCenters,
    analysis,
    userData,
    allModels,
    dailyCumulativeData,
    codingAgentAnalysis,
    codeReviewAnalysis,
    reportMonth,
    view,
    setView,
    isDetailViewActive,
    filename,
    onReset
  };

  return (
    <AnalysisContext.Provider value={value}>
      {children}
    </AnalysisContext.Provider>
  );
}

export function useAnalysisContext(): AnalysisContextValue {
  const ctx = useContext(AnalysisContext);
  if (!ctx) {
    throw new Error('useAnalysisContext must be used within an AnalysisProvider');
  }
  return ctx;
}
