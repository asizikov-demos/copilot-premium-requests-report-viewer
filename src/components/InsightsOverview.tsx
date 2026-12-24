'use client';

import { useEffect, useMemo, useRef } from 'react';
import { ArrowLeftIcon } from '@primer/octicons-react';
import { Button } from '@primer/react';

import { describeFocus } from '@/navigation/focus';
import { useReportRoute } from '@/navigation/ReportNavigation';
import { buildAdvisoriesFromCategories } from '@/utils/analytics/advisory';
import { CONSUMPTION_THRESHOLDS } from '@/utils/analytics/insights';
import { formatDecimalQuantity } from '@/utils/formatters';
import { buildConsumptionCategoriesFromArtifacts, buildFeatureUtilizationFromArtifacts } from '@/utils/ingestion/analytics';
import type { QuotaArtifacts, UsageArtifacts, FeatureUsageArtifacts } from '@/utils/ingestion/types';

import { UserCategoryTable } from './analysis/UserCategoryTable';
import { AdvisorySection } from './insights/AdvisorySection';

interface InsightsOverviewProps {
  quotaArtifacts: QuotaArtifacts;
  usageArtifacts: UsageArtifacts;
  featureUsageArtifacts: FeatureUsageArtifacts;
}

type Category = 'powerUsers' | 'averageUsers' | 'lowAdoptionUsers';

const categories: { id: Category; slug: string; title: string; threshold: string; dot: string; description: string }[] = [
  { id: 'powerUsers', slug: 'power-users', title: 'Power users', threshold: `${CONSUMPTION_THRESHOLDS.powerMinPct}%+ of quota`, dot: 'bg-(--bgColor-success-emphasis)', description: 'High consumption. Learn from established workflows and share useful practices.' },
  { id: 'averageUsers', slug: 'average-users', title: 'Average users', threshold: `${CONSUMPTION_THRESHOLDS.averageMinPct}% to <${CONSUMPTION_THRESHOLDS.powerMinPct}%`, dot: 'bg-(--bgColor-attention-emphasis)', description: 'Moderate consumption. Look for opportunities to broaden useful workflows.' },
  { id: 'lowAdoptionUsers', slug: 'low-adoption', title: 'Low adoption', threshold: `<${CONSUMPTION_THRESHOLDS.averageMinPct}% of quota`, dot: 'bg-(--bgColor-danger-emphasis)', description: 'Low consumption is a conversation starter, not a measure of productivity.' },
];

export function InsightsOverview({ quotaArtifacts, usageArtifacts, featureUsageArtifacts }: InsightsOverviewProps) {
  const { route, history } = useReportRoute();
  const selectedCategory = route.view === 'insights'
    ? categories.find(category => category.slug === route.detail)?.id ?? null
    : null;
  const isUnknownGroup = route.view === 'insights' && route.detail !== null && selectedCategory === null;
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const returnTarget = useRef<HTMLButtonElement | null>(null);
  const returnCategory = useRef<Category | null>(null);

  const insightsData = useMemo(() => buildConsumptionCategoriesFromArtifacts(usageArtifacts, quotaArtifacts),
    [usageArtifacts, quotaArtifacts]);
  const featureUtilization = useMemo(() => buildFeatureUtilizationFromArtifacts(featureUsageArtifacts), [featureUsageArtifacts]);
  const totalUsers = usageArtifacts.userCount;
  const classifiedUsers = categories.reduce((total, category) => total + insightsData[category.id].length, 0);
  const unknownQuotaUsers = totalUsers - classifiedUsers;
  const advisories = useMemo(() => buildAdvisoriesFromCategories(insightsData.lowAdoptionUsers, totalUsers), [insightsData, totalUsers]);
  const selected = categories.find(category => category.id === selectedCategory);
  const features = [
    { name: 'Code Review', ...featureUtilization.codeReview },
    { name: 'Cloud Agent', ...featureUtilization.codingAgent },
    { name: 'Spark', ...featureUtilization.spark },
    { name: 'Code Quality', ...featureUtilization.codeQuality },
  ];

  useEffect(() => {
    if (isUnknownGroup) history.navigate({ view: 'insights', detail: null }, { replace: true });
  }, [history, isUnknownGroup]);

  const openCategory = (category: Category) => {
    returnCategory.current = category;
    const slug = categories.find(entry => entry.id === category)!.slug;
    history.navigate({ view: 'insights', detail: slug }, { parent: true, opener: describeFocus() });
  };

  useEffect(() => {
    if (selectedCategory) detailHeading.current?.focus();
    else returnTarget.current?.focus();
  }, [selectedCategory]);

  return (
    <div className="w-full space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-(--fgColor-default)">Consumption Insights</h2>
        <p className="mt-1.5 text-sm text-(--fgColor-muted)">Understand consumption. Find the right follow-up.</p>
      </div>
      {selected && selectedCategory ? (
        <div className="space-y-4">
          <Button leadingVisual={ArrowLeftIcon} onClick={() => history.closeDetail()}>
            Back to overview
          </Button>
          <section className="overflow-hidden rounded-md border border-(--borderColor-default) bg-(--bgColor-default)">
            <div className="border-b border-(--borderColor-default) px-5 py-4">
              <h3 ref={detailHeading} tabIndex={-1} className="text-sm font-semibold text-(--fgColor-default)">{selected.title}</h3>
              <p className="mt-1 text-xs text-(--fgColor-muted)">{selected.description}</p>
            </div>
            <UserCategoryTable key={selectedCategory} users={insightsData[selectedCategory]} />
          </section>
        </div>
      ) : (
        <>
          <div className="grid gap-px overflow-hidden rounded-md border border-(--borderColor-default) bg-(--borderColor-default) sm:grid-cols-3">
            {categories.map(category => (
              <button
                key={category.id}
                ref={element => { if (element && returnCategory.current === category.id) returnTarget.current = element; }}
                onClick={() => openCategory(category.id)}
                className="group bg-(--bgColor-default) p-5 text-left transition-colors hover:bg-(--bgColor-muted)"
              >
                <span className="flex items-center gap-2 text-xs font-medium text-(--fgColor-muted)"><span className={`h-2 w-2 rounded-full ${category.dot}`} />{category.title}</span>
                <span className="mt-3 flex items-baseline gap-2"><span className="text-3xl font-semibold tabular-nums text-(--fgColor-default)">{insightsData[category.id].length}</span><span className="text-xs text-(--fgColor-muted)">/ {totalUsers} users</span></span>
                <span className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-(--fgColor-muted)">{category.threshold}<span className="text-(--fgColor-accent) group-hover:underline">Explore &rarr;</span></span>
              </button>
            ))}
          </div>
          {unknownQuotaUsers > 0 && <p className="text-xs text-(--fgColor-muted)">{unknownQuotaUsers} {unknownQuotaUsers === 1 ? 'user has' : 'users have'} an unknown quota and {unknownQuotaUsers === 1 ? 'is' : 'are'} not included in consumption groups.</p>}
          {totalUsers === 0 && <p className="text-sm text-(--fgColor-muted)">No named-user consumption is available for this period.</p>}
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <section className="min-w-0 overflow-hidden rounded-md border border-(--borderColor-default) bg-(--bgColor-default)">
              <div className="border-b border-(--borderColor-default) px-5 py-4">
                <h3 className="text-sm font-semibold text-(--fgColor-default)">Feature reach</h3>
                <p className="mt-1 text-xs text-(--fgColor-muted)">How many people use each specialized feature</p>
              </div>
              <div className="divide-y divide-(--borderColor-default) px-5">
                {features.map(feature => (
                  <div key={feature.name} className="py-4">
                    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><span className="text-sm font-medium text-(--fgColor-default)">{feature.name}</span><span className="text-xs text-(--fgColor-muted)"><strong className="font-medium text-(--fgColor-default)">{feature.userCount}</strong> / {totalUsers} users</span></div>
                    <svg viewBox="0 0 240 6" preserveAspectRatio="none" className="h-1.5 w-full rounded-full" role="img" aria-label={`${feature.name}: ${feature.userCount} of ${totalUsers} users`}>
                      <rect width="240" height="6" className="fill-(--progressBar-track-bgColor)" />
                      <rect width={totalUsers > 0 ? Math.min(feature.userCount / totalUsers, 1) * 240 : 0} height="6" className="fill-(--progressBar-bgColor-accent)" />
                    </svg>
                    <div className="mt-2 flex flex-wrap justify-between gap-1 text-xs text-(--fgColor-muted)"><span>{formatDecimalQuantity(feature.totalCredits)} AI Credits</span><span>{feature.averagePerUser.toFixed(1)} credits / active user</span></div>
                  </div>
                ))}
                <p className="py-4 text-xs leading-5 text-(--fgColor-muted)">Users may use multiple features. Unattributed usage is included in credit totals, not user counts.</p>
              </div>
            </section>
            <AdvisorySection advisories={advisories} onExplore={() => openCategory('lowAdoptionUsers')} />
          </div>
        </>
      )}
    </div>
  );
}
