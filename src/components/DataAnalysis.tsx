'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { useNavigationSnapshot, useReportHistory } from '@/navigation/ReportNavigation';
import { whenIdle } from '@/navigation/lazyComponent';
import { RouteFocus } from '@/navigation/RouteFocus';
import { VIEW_LABELS, type ViewKey } from '@/navigation/routes';

import { ViewBoundary } from './analysis/ViewBoundary';
import { ReportViews } from './analysis/reportViews';
import type { OverviewModelPageState } from './overview/ReportOverview';
import styles from './DataAnalysis.module.css';

interface DataAnalysisProps {
  ingestionResult: import('@/utils/ingestion').IngestionResult;
  filename: string;
  onReset: () => void;
}

type NavigationItem = {
  key: ViewKey;
  label: string;
  icon: Icon;
};

const navItem = (key: ViewKey, icon: Icon): NavigationItem => ({ key, label: VIEW_LABELS[key], icon });

const COST_CENTERS_NAV_ITEM = navItem('costCenters', BriefcaseIcon);
const ORGANIZATIONS_NAV_ITEM = navItem('organizations', OrganizationIcon);

const NAV_ITEMS: NavigationItem[] = [
  navItem('overview', HomeIcon),
  navItem('users', PeopleIcon),
  navItem('codingAgent', AgentIcon),
  navItem('insights', LightBulbIcon),
  navItem('modelTrends', AiModelIcon),
];

const AI_USAGE_NAV_ITEM = navItem('aiUsage', CreditCardIcon);

const DETAIL_LABELS: Partial<Record<ViewKey, string>> = {
  users: 'User details',
  costCenters: 'Cost center details',
  organizations: 'Organization details',
  insights: 'Consumption group',
};

const APP_TITLE = 'AI Usage Report Viewer';

function DataAnalysisInner() {
  const [modelPageState, setModelPageState] = useState<OverviewModelPageState | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const contentRef = useRef<HTMLElement>(null);
  const history = useReportHistory();
  const snapshot = useNavigationSnapshot(history);
  const {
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
  // An address for a section this report doesn't have shows Overview.
  const isAvailable = navItems.some(item => item.key === snapshot.route.view);
  const view: ViewKey = isAvailable ? snapshot.route.view : 'overview';
  const activeNavItem = navItems.find(item => item.key === view) ?? navItems[0];
  const pageLabel = (snapshot.route.detail !== null && isAvailable && DETAIL_LABELS[view]) || VIEW_LABELS[view];

  useEffect(() => {
    if (!isAvailable) history.navigate({ view: 'overview', detail: null }, { replace: true });
  }, [history, isAvailable]);

  useEffect(() => {
    document.title = `${pageLabel} · ${APP_TITLE}`;
    return () => { document.title = APP_TITLE; };
  }, [pageLabel]);

  // Download the other sections in the background so switching feels instant.
  useEffect(() => {
    let cancelIdle = () => {};
    let cancelled = false;
    const remaining = navItems.map(item => item.key);
    const next = () => {
      cancelIdle = whenIdle(() => {
        const key = remaining.shift();
        if (key && !cancelled) void ReportViews[key].preload().then(next);
      });
    };
    next();
    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, [navItems]);

  const showView = (key: ViewKey) => history.navigate({ view: key, detail: null });
  // Focus stays on the navigation after choosing a section, so page changes are announced.
  const announcement = snapshot.cause === 'start' ? '' : pageLabel;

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
              onClick={() => showView(item.key)}
              onMouseEnter={() => void ReportViews[item.key].preload()}
              onFocus={() => void ReportViews[item.key].preload()}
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
                <ActionList.Item key={key} selected={view === key} onSelect={() => showView(key)}>
                  <ActionList.LeadingVisual><Icon size={16} /></ActionList.LeadingVisual>
                  {label}
                </ActionList.Item>
              ))}
            </ActionList>
          </ActionMenu.Overlay>
        </ActionMenu>
      </div>

      <section
        ref={contentRef}
        data-report-content
        tabIndex={-1}
        aria-label={pageLabel}
        className="w-full min-w-0"
      >
        <ViewBoundary key={view} label={VIEW_LABELS[view]}>
          {view === 'users' ? (
            <ReportViews.users
              userData={userData}
              dailyCumulativeData={dailyCumulativeData}
              quotaArtifacts={quotaArtifacts}
              usageArtifacts={usageArtifacts}
              billingArtifacts={billingArtifacts}
            />
          ) : view === 'costCenters' ? (
            <ReportViews.costCenters />
          ) : view === 'organizations' ? (
            <ReportViews.organizations />
          ) : view === 'codingAgent' ? (
            <ReportViews.codingAgent
              codingAgentUsers={codingAgentAnalysis.users}
              totalUniqueUsers={codingAgentAnalysis.totalUniqueUsers}
              adoptionRate={codingAgentAnalysis.adoptionRate}
              codeReviewAnalysis={codeReviewAnalysis}
            />
          ) : view === 'insights' ? (
            <ReportViews.insights
              quotaArtifacts={quotaArtifacts}
              usageArtifacts={usageArtifacts}
              featureUsageArtifacts={featureUsageArtifacts}
            />
          ) : view === 'modelTrends' ? (
            <ReportViews.modelTrends />
          ) : view === 'aiUsage' ? (
            <ReportViews.aiUsage />
          ) : (
            <ReportViews.overview modelPageState={modelPageState} onModelPageChange={setModelPageState} />
          )}
          <RouteFocus contentRef={contentRef} snapshot={snapshot} history={history} />
        </ViewBoundary>
      </section>
      <p className="sr-only" role="status" data-route-announcer>{announcement}</p>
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
