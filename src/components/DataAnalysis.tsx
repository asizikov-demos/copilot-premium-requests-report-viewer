'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AgentIcon,
  AiModelIcon,
  BriefcaseIcon,
  CreditCardIcon,
  HomeIcon,
  type Icon,
  LightBulbIcon,
  OrganizationIcon,
  PeopleIcon,
  SidebarCollapseIcon,
  SidebarExpandIcon,
} from '@primer/octicons-react';
import { ActionList, ActionMenu, Button, NavList, Tooltip } from '@primer/react';

import { AnalysisProvider, useAnalysisContext } from '@/context/AnalysisContext';

import { AiUsageOverview } from './AiUsageOverview';
import { CodingAgentOverview } from './CodingAgentOverview';
import { CostCentersOverview } from './CostCentersOverview';
import { InsightsOverview } from './InsightsOverview';
import { ModelUsageTrendsOverview } from './ModelUsageTrendsOverview';
import { OrganizationsOverview } from './OrganizationsOverview';
import { UsersOverview } from './UsersOverview';
import { ReportOverview, type OverviewModelPageState } from './overview/ReportOverview';
import styles from './DataAnalysis.module.css';

interface DataAnalysisProps {
  ingestionResult: import('@/utils/ingestion').IngestionResult;
  filename: string;
  onReset: () => void;
}

type NavigationItem = {
  key: 'overview' | 'users' | 'costCenters' | 'organizations' | 'codingAgent' | 'insights' | 'modelTrends' | 'aiUsage';
  label: string;
  icon: Icon;
};

const COST_CENTERS_NAV_ITEM: NavigationItem = { key: 'costCenters', label: 'Cost Centers', icon: BriefcaseIcon };
const ORGANIZATIONS_NAV_ITEM: NavigationItem = { key: 'organizations', label: 'Organizations', icon: OrganizationIcon };

const NAV_ITEMS: NavigationItem[] = [
  { key: 'overview', label: 'Overview', icon: HomeIcon },
  { key: 'users', label: 'Users', icon: PeopleIcon },
  { key: 'codingAgent', label: 'Agent Adoption', icon: AgentIcon },
  { key: 'insights', label: 'Insights', icon: LightBulbIcon },
  { key: 'modelTrends', label: 'Models', icon: AiModelIcon },
];

const AI_USAGE_NAV_ITEM: NavigationItem = { key: 'aiUsage', label: 'AI Usage', icon: CreditCardIcon };

function DataAnalysisInner() {
  const [modelPageState, setModelPageState] = useState<OverviewModelPageState | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const {
    view,
    setView,
    analysis,
    userData,
    dailyCumulativeData,
    codingAgentAnalysis,
    codeReviewAnalysis,
    modelDailyArtifacts,
    reportHasCostCenters: hasCostCenters,
    reportHasOrganizations: hasOrganizations,
    filename,
    quotaArtifacts,
    usageArtifacts,
    featureUsageArtifacts,
    billingArtifacts
  } = useAnalysisContext();

  const aicMetricsAvailable = billingArtifacts?.hasAnyAicData === true;
  const navItems = useMemo(() => {
    const items = [...NAV_ITEMS];
    let insertIdx = 2; // After 'users'
    if (hasCostCenters) {
      items.splice(insertIdx, 0, COST_CENTERS_NAV_ITEM);
      insertIdx++;
    }
    if (hasOrganizations) {
      items.splice(insertIdx, 0, ORGANIZATIONS_NAV_ITEM);
    }
    if (aicMetricsAvailable) {
      items.push(AI_USAGE_NAV_ITEM);
    }
    return items;
  }, [aicMetricsAvailable, hasCostCenters, hasOrganizations]);
  const activeNavItem = navItems.find(item => item.key === view) ?? navItems[0];

  useEffect(() => {
    if (!hasCostCenters && view === 'costCenters') {
      setView('overview');
    }
    if (!hasOrganizations && view === 'organizations') {
      setView('overview');
    }
    if (!aicMetricsAvailable && view === 'aiUsage') {
      setView('overview');
    }
  }, [aicMetricsAvailable, hasCostCenters, hasOrganizations, setView, view]);

  return (
    <div className={`${styles.shell} ${sidebarCollapsed ? styles.collapsed : ''} w-full`}>
      <section className={`${styles.infoBar} -mx-6 -mt-8 mb-6 px-6 py-3 bg-(--bgColor-muted) border-b border-(--borderColor-default)`} aria-label="Report information">
        <div className={`${styles.infoContents} flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-(--fgColor-muted)`}>
          <span className={styles.filename}>File: <span className="font-semibold text-(--fgColor-default)">{filename}</span></span>
          <span className="hidden sm:inline text-(--fgColor-disabled)">|</span>
          <span>Report window: <span className="font-semibold text-(--fgColor-default)">{analysis.timeFrame.start} to {analysis.timeFrame.end}</span></span>
          <span className="hidden sm:inline text-(--fgColor-disabled)">|</span>
          <span>Total rows: <span className="font-semibold text-(--fgColor-default)">{modelDailyArtifacts.rowCount.toLocaleString()}</span></span>
        </div>
      </section>

      <aside className={styles.sidebar} aria-label="Navigation sidebar">
        <NavList id="main-navigation" aria-label="Report sections" className={styles.navigation} disableItemGap>
          {navItems.map((item) => (
            <NavList.Item
              key={item.key}
              as="button"
              type="button"
              className={styles.item}
              aria-current={view === item.key ? 'page' : undefined}
              tooltipText={sidebarCollapsed ? item.label : undefined}
              onClick={() => setView(item.key)}
            >
              <NavList.LeadingVisual>
                <item.icon size={16} />
              </NavList.LeadingVisual>
              <span className={sidebarCollapsed ? 'sr-only' : undefined}>{item.label}</span>
            </NavList.Item>
          ))}
        </NavList>
        <Tooltip text={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} direction="e">
          <Button
            variant="invisible"
            block
            alignContent="start"
            className={styles.toggle}
            icon={sidebarCollapsed ? SidebarExpandIcon : undefined}
            leadingVisual={sidebarCollapsed ? undefined : SidebarCollapseIcon}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
            aria-controls="main-navigation"
            onClick={() => setSidebarCollapsed(value => !value)}
          >
            {sidebarCollapsed ? null : 'Collapse sidebar'}
          </Button>
        </Tooltip>
      </aside>

      <div className={styles.content}>
      <div className={styles.mobileNavigation}>
        <ActionMenu>
          <ActionMenu.Button aria-label={`Navigate to section: ${activeNavItem.label}`}>
            {activeNavItem.label}
          </ActionMenu.Button>
          <ActionMenu.Overlay>
            <ActionList selectionVariant="single">
              {navItems.map(({ key, label, icon: Icon }) => (
                <ActionList.Item key={key} selected={view === key} onSelect={() => setView(key)}>
                  <ActionList.LeadingVisual><Icon size={16} /></ActionList.LeadingVisual>
                  {label}
                </ActionList.Item>
              ))}
            </ActionList>
          </ActionMenu.Overlay>
        </ActionMenu>
      </div>

      <div className="w-full min-w-0">
          {view === 'users' ? (
            <UsersOverview
              userData={userData}
              dailyCumulativeData={dailyCumulativeData}
              quotaArtifacts={quotaArtifacts}
              usageArtifacts={usageArtifacts}
              billingArtifacts={billingArtifacts}
            />
          ) : view === 'costCenters' ? (
            <CostCentersOverview />
          ) : view === 'organizations' ? (
            <OrganizationsOverview />
          ) : view === 'codingAgent' ? (
            <CodingAgentOverview
              codingAgentUsers={codingAgentAnalysis.users}
              totalUniqueUsers={codingAgentAnalysis.totalUniqueUsers}
              adoptionRate={codingAgentAnalysis.adoptionRate}
              codeReviewAnalysis={codeReviewAnalysis}
            />
          ) : view === 'insights' ? (
            <InsightsOverview
              quotaArtifacts={quotaArtifacts}
              usageArtifacts={usageArtifacts}
              featureUsageArtifacts={featureUsageArtifacts}
            />
          ) : view === 'modelTrends' ? (
            <ModelUsageTrendsOverview />
          ) : view === 'aiUsage' ? (
            <AiUsageOverview />
          ) : (
            <ReportOverview modelPageState={modelPageState} onModelPageChange={setModelPageState} />
          )}
      </div>
      </div>
    </div>
  );
}

export function DataAnalysis(props: DataAnalysisProps) {
  const { ingestionResult, filename, onReset } = props;
  return (
    <AnalysisProvider ingestionResult={ingestionResult} filename={filename} onReset={onReset}>
      <DataAnalysisInner />
    </AnalysisProvider>
  );
}
