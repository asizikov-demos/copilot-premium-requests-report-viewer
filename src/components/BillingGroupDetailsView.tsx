'use client';

import React, { useId, useMemo, useState } from 'react';
import { ChevronRightIcon, CopyIcon, SearchIcon } from '@primer/octicons-react';
import { FormControl, TextInput } from '@primer/react';

import { DailyConsumptionChart } from '@/components/charts/DailyConsumptionChart';
import { useAnalysisContext } from '@/context/AnalysisContext';
import { selectBillingGroupDetails } from '@/utils/ingestion/DetailPagesAggregator';
import type { DetailArtifacts } from '@/utils/ingestion/DetailAggregator';
import { ModelDailyStackedChart } from '@/components/charts/ModelDailyStackedChart';
import { Table, TableBody, TableCell, TableDetailRow, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/primitives/Table';
import { paginateRows, TablePagination } from '@/components/primitives/TablePagination';
import { dataVizColor } from '@/constants/primerTokens';
import type { BillingCostLabels } from '@/utils/billingLabels';
import { buildBillingMonthDates } from '@/utils/dateKeys';
import { selectDetailTimeline } from '@/utils/ingestion/DetailAggregator';
import { formatCurrency, formatDecimalQuantity, formatUsageAccount, formatUtcDateLabel } from '@/utils/formatters';
import type { ProductCategory } from '@/utils/productClassification';

const PRODUCT_CATEGORY_COLORS: Record<ProductCategory, string> = {
  'Copilot': dataVizColor('blue'),
  'Spark': dataVizColor('yellow'),
  'Coding Agent': dataVizColor('teal'),
  'Code Review': dataVizColor('purple'),
  'Code Quality': dataVizColor('green'),
};
interface BillingGroupDailyChartDatum {
  date: string;
  totalCredits: number;
  [product: string]: string | number;
}

export interface BillingGroupDetailsViewProps {
  /** Name of the selected group, e.g. an organization or a cost center. */
  groupName: string;
  /** Lowercase singular noun for the group, e.g. `organization`. */
  groupLabel: string;
  /** Lowercase plural noun used as the breadcrumb root, e.g. `organizations`. */
  groupsLabel: string;
  /** Prefix for the generated daily breakdown detail element ids. */
  detailIdPrefix: string;
  groupKind: 'organization' | 'costCenter';
  costLabels: BillingCostLabels;
  /** Renders a searchable per-user spend table for the group. */
  onBack: () => void;
}

export function BillingGroupDetailsView(props: BillingGroupDetailsViewProps) {
  const { detailPagesArtifacts, reportMonth } = useAnalysisContext();
  const data = useMemo(() => selectBillingGroupDetails(detailPagesArtifacts, props.groupKind, props.groupName),
    [detailPagesArtifacts, props.groupKind, props.groupName]);
  return <BillingGroupDetailsContent {...props} data={data} reportMonth={reportMonth} />;
}

export function BillingGroupDetailsContent({
  groupName,
  groupLabel,
  groupsLabel,
  detailIdPrefix,
  data,
  reportMonth,
  costLabels,
  onBack,
}: BillingGroupDetailsViewProps & { data: { details: DetailArtifacts }; reportMonth?: string }) {
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [userPage, setUserPage] = useState(0);
  const productTitleId = useId();
  const accountsTitleId = useId();
  const dailyTitleId = useId();

  const { details } = data;
  const { productCosts, dailyRows, totals } = details;
  const dailyConsumption = useMemo(
    () => selectDetailTimeline(details, reportMonth).dailyConsumption,
    [details, reportMonth]
  );
  const userCount = details.userRows.filter((row) => row.appClientId === undefined).length;
  const hasApps = details.userRows.some((row) => row.appClientId !== undefined);
  const accountsLabel = hasApps ? 'Users and apps' : 'Users';
  const userRows = details.userRows;

  const filteredUserRows = useMemo(() => {
    const query = userSearch.trim().toLowerCase();

    return query === '' ? userRows : userRows.filter((row) =>
      formatUsageAccount(row).toLowerCase().includes(query) || row.userId?.toLowerCase().includes(query)
    );
  }, [userRows, userSearch]);
  const { pageItems: paginatedUserRows, activePage: activeUserPage } = useMemo(
    () => paginateRows(filteredUserRows, userPage),
    [filteredUserRows, userPage]
  );

  const productLabels = useMemo(() => productCosts.map((product) => product.label), [productCosts]);
  const productColors = useMemo(() => Object.fromEntries(
    productCosts.map((product) => [product.label, PRODUCT_CATEGORY_COLORS[product.category]])
  ), [productCosts]);

  const chartData = useMemo((): BillingGroupDailyChartDatum[] => {
    const byDate = new Map(dailyRows.map(row => [row.date, row]));
    return buildBillingMonthDates(reportMonth).map(date => {
      const row = byDate.get(date);
      const datum: BillingGroupDailyChartDatum = { date, totalCredits: row?.quantity ?? 0 };

      for (const label of productLabels) {
        datum[label] = 0;
      }
      for (const product of row?.products ?? []) {
        datum[product.label] = product.credits;
      }

      return datum;
    });
  }, [dailyRows, reportMonth, productLabels]);

  const showCosts = totals.gross > 0 || totals.net > 0;
  const detailColSpan = 2 + (showCosts ? 3 : 0);

  const handleCopyGroupName = async () => {
    try {
      await navigator.clipboard.writeText(groupName);
    } catch (error) {
      console.error(`Failed to copy ${groupLabel} to clipboard:`, error);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <nav aria-label="Breadcrumb">
          <ol className="flex items-center gap-2">
            <li>
              <button
                type="button"
                onClick={onBack}
                className="text-2xl font-semibold tracking-tight text-(--fgColor-accent) hover:underline rounded-sm"
              >
                {groupsLabel}
              </button>
            </li>
            <li aria-hidden="true" className="text-2xl font-semibold tracking-tight text-(--fgColor-muted)">/</li>
            <li>
              <button
                type="button"
                onClick={handleCopyGroupName}
                title={`Click to copy ${groupLabel}`}
                className="text-2xl font-semibold tracking-tight text-(--fgColor-default) hover:text-(--fgColor-accent) transition-colors duration-150 rounded-sm inline-flex items-center gap-2 group"
              >
                {groupName}
                <CopyIcon
                  size={16}
                  className="text-(--fgColor-muted) group-hover:text-(--fgColor-accent) transition-colors duration-150"
                />
              </button>
            </li>
          </ol>
        </nav>

        <p className="text-sm text-(--fgColor-muted) mt-1">
          {userCount} {userCount === 1 ? 'user' : 'users'}
        </p>
      </div>

      <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
        <Table aria-label={`${groupName} summary`}>
          <TableHead>
            <TableRow>
              <TableHeader kind="number">AI Credits</TableHeader>
              <TableHeader kind="number">{costLabels.gross}</TableHeader>
              <TableHeader kind="number">{costLabels.discountSummary}</TableHeader>
              <TableHeader kind="number">{costLabels.netSummary}</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            <TableRow>
              <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatDecimalQuantity(totals.quantity)}</TableCell>
              <TableCell kind="number">{formatCurrency(totals.gross)}</TableCell>
              <TableCell kind="number" className="text-(--fgColor-success)">-{formatCurrency(totals.discount)}</TableCell>
              <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatCurrency(totals.net)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      {dailyConsumption.length > 0 && (
        <section aria-labelledby={`${detailIdPrefix}-usd-consumption-title`} className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden min-h-[20rem]">
          <div className="px-5 py-4 border-b border-(--borderColor-default)">
            <h3 id={`${detailIdPrefix}-usd-consumption-title`} className="text-sm font-medium text-(--fgColor-default)">Daily Consumption (USD)</h3>
            <p className="text-xs text-(--fgColor-muted) mt-1">Included and additional usage by day in USD</p>
          </div>
          <div className="p-5">
            <div className="h-72 sm:h-96 2xl:h-[28rem] w-full">
              <DailyConsumptionChart data={dailyConsumption} />
            </div>
          </div>
        </section>
      )}

      <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-(--borderColor-default)">
          <h3 id={productTitleId} className="text-sm font-medium text-(--fgColor-default)">Spend per Product</h3>
          <p className="text-xs text-(--fgColor-muted) mt-0.5">
            AI credit consumption attributed to this {groupLabel}.
          </p>
        </div>
        {productCosts.length > 0 ? (
            <Table aria-labelledby={productTitleId}>
              <TableHead>
                <TableRow>
                  <TableHeader>Product</TableHeader>
                  <TableHeader kind="number">AI Credits</TableHeader>
                  {showCosts && (
                    <>
                      <TableHeader kind="number">{costLabels.gross}</TableHeader>
                      <TableHeader kind="number">{costLabels.discount}</TableHeader>
                      <TableHeader kind="number">{costLabels.net}</TableHeader>
                    </>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {productCosts.map((product) => (
                  <TableRow key={product.label}>
                    <TableRowHeader>{product.label}</TableRowHeader>
                    <TableCell kind="number">{formatDecimalQuantity(product.credits)}</TableCell>
                    {showCosts && (
                      <>
                        <TableCell kind="number">{formatCurrency(product.gross)}</TableCell>
                        <TableCell kind="number" className="text-(--fgColor-success)">-{formatCurrency(product.discount)}</TableCell>
                        <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatCurrency(product.net)}</TableCell>
                      </>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
        ) : (
          <div className="flex items-center justify-center h-64 text-(--fgColor-muted) text-sm">
            No data available
          </div>
        )}
      </div>

      <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-(--borderColor-default) flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 id={accountsTitleId} className="text-sm font-medium text-(--fgColor-default)">{accountsLabel}</h3>
            <p className="text-xs text-(--fgColor-muted) mt-0.5">
              Showing {filteredUserRows.length} of {userRows.length} {hasApps ? 'accounts' : userRows.length === 1 ? 'user' : 'users'} in this {groupLabel}.
            </p>
          </div>
          <FormControl>
            <FormControl.Label visuallyHidden>Search {accountsLabel.toLowerCase()}</FormControl.Label>
            <TextInput
              block
              leadingVisual={SearchIcon}
              value={userSearch}
              onChange={(event) => {
                setUserSearch(event.target.value);
                setUserPage(0);
              }}
              placeholder={hasApps ? 'Filter by user or app client ID...' : 'Filter by username...'}
              className="min-w-56"
            />
          </FormControl>
        </div>
        {filteredUserRows.length > 0 ? (
          <>
            <Table aria-labelledby={accountsTitleId}>
              <TableHead>
                <TableRow>
                  <TableHeader>{hasApps ? 'User / app' : 'User'}</TableHeader>
                  <TableHeader kind="number">AI Credits</TableHeader>
                  {showCosts && (
                    <>
                      <TableHeader kind="number">{costLabels.gross}</TableHeader>
                      <TableHeader kind="number">{costLabels.discount}</TableHeader>
                      <TableHeader kind="number">{costLabels.net}</TableHeader>
                    </>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {paginatedUserRows.map((row) => (
                  <TableRow key={row.userKey ?? row.user}>
                    <TableRowHeader>
                      {formatUsageAccount(row)}
                      {row.userId && <span className="ml-2 text-xs font-normal text-(--fgColor-muted)">ID: {row.userId}</span>}
                    </TableRowHeader>
                    <TableCell kind="number">{formatDecimalQuantity(row.quantity)}</TableCell>
                    {showCosts && (
                      <>
                        <TableCell kind="number">{formatCurrency(row.gross)}</TableCell>
                        <TableCell kind="number" className="text-(--fgColor-success)">-{formatCurrency(row.discount)}</TableCell>
                        <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatCurrency(row.net)}</TableCell>
                      </>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <TablePagination
              ariaLabel="Users pagination"
              currentPage={activeUserPage}
              itemCount={filteredUserRows.length}
              onPageChange={setUserPage}
            />
          </>
        ) : (
          <div className="flex items-center justify-center h-64 text-(--fgColor-muted) text-sm">
            {userRows.length === 0 ? 'No data available' : `No ${hasApps ? 'users or apps' : 'users'} match "${userSearch}"`}
          </div>
        )}
      </div>

      <section aria-labelledby="daily-product-consumption-title" className="overflow-hidden rounded-md border border-(--borderColor-default) bg-(--bgColor-default)">
        <div className="border-b border-(--borderColor-default) px-5 py-4">
          <h3 id="daily-product-consumption-title" className="text-sm font-medium text-(--fgColor-default)">Daily Consumption</h3>
          <p className="mt-1 text-xs text-(--fgColor-muted)">Daily ai credits stacked by product.</p>
        </div>
        <div className="p-5">
          {chartData.length > 0 ? (
            <div className="h-72 sm:h-96 w-full">
              <ModelDailyStackedChart
                data={chartData}
                models={productLabels}
                modelColors={productColors}
                valueUnitLabel="ai credits"
              />
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center text-sm text-(--fgColor-muted)">
              No data available
            </div>
          )}
        </div>
      </section>

      {dailyRows.length > 0 && (
        <div className="bg-(--bgColor-default) border border-(--borderColor-default) rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-(--borderColor-default)">
            <h3 id={dailyTitleId} className="text-sm font-medium text-(--fgColor-default)">Daily Consumption Breakdown</h3>
            <p className="text-xs text-(--fgColor-muted) mt-0.5">Expand a day to view consumption by product.</p>
          </div>
            <Table aria-labelledby={dailyTitleId}>
              <TableHead>
                <TableRow>
                  <TableHeader>Date</TableHeader>
                  <TableHeader kind="number">AI Credits</TableHeader>
                  {showCosts && (
                    <>
                      <TableHeader kind="number">{costLabels.gross}</TableHeader>
                      <TableHeader kind="number">{costLabels.discount}</TableHeader>
                      <TableHeader kind="number">{costLabels.net}</TableHeader>
                    </>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {dailyRows.map((row, index) => {
                  const isExpanded = expandedDate === row.date;
                  const detailsId = `${detailIdPrefix}-${index}`;

                  return (
                    <React.Fragment key={row.date}>
                      <TableRow>
                        <TableRowHeader>
                          {row.products.length > 0 ? (
                            <button
                              type="button"
                              className="flex w-full items-center gap-3 text-left"
                              aria-expanded={isExpanded}
                              aria-controls={detailsId}
                              onClick={() => setExpandedDate(isExpanded ? null : row.date)}
                            >
                              <ChevronRightIcon
                                size={16}
                                className={`shrink-0 text-(--fgColor-muted) transition-transform duration-150 ${isExpanded ? 'rotate-90' : ''}`}
                              />
                              {formatUtcDateLabel(row.date)}
                            </button>
                          ) : (
                            <span className="flex items-center gap-3 pl-7">{formatUtcDateLabel(row.date)}</span>
                          )}
                        </TableRowHeader>
                        <TableCell kind="number" className="font-semibold text-(--fgColor-default)">
                          {formatDecimalQuantity(row.quantity)}
                        </TableCell>
                        {showCosts && (
                          <>
                            <TableCell kind="number">{formatCurrency(row.gross)}</TableCell>
                            <TableCell kind="number" className="text-(--fgColor-success)">-{formatCurrency(row.discount)}</TableCell>
                            <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatCurrency(row.net)}</TableCell>
                          </>
                        )}
                      </TableRow>
                      {isExpanded && row.products.length > 0 && (
                        <TableDetailRow id={detailsId} columnCount={detailColSpan}>
                            <Table density="compact" aria-label={`${formatUtcDateLabel(row.date)} product consumption`}>
                              <TableHead>
                                <TableRow>
                                  <TableHeader><span className="ml-7">Product</span></TableHeader>
                                  <TableHeader kind="number">AI Credits</TableHeader>
                                  {showCosts && (
                                    <>
                                      <TableHeader kind="number">{costLabels.gross}</TableHeader>
                                      <TableHeader kind="number">{costLabels.discount}</TableHeader>
                                      <TableHeader kind="number">{costLabels.net}</TableHeader>
                                    </>
                                  )}
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {row.products.map((product) => (
                                  <TableRow key={product.label}>
                                    <TableRowHeader><span className="ml-7">{product.label}</span></TableRowHeader>
                                    <TableCell kind="number">{formatDecimalQuantity(product.credits)}</TableCell>
                                    {showCosts && (
                                      <>
                                        <TableCell kind="number">{formatCurrency(product.gross)}</TableCell>
                                        <TableCell kind="number" className="text-(--fgColor-success)">-{formatCurrency(product.discount)}</TableCell>
                                        <TableCell kind="number" className="font-semibold text-(--fgColor-default)">{formatCurrency(product.net)}</TableCell>
                                      </>
                                    )}
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                        </TableDetailRow>
                      )}
                    </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>
        </div>
      )}
    </div>
  );
}
