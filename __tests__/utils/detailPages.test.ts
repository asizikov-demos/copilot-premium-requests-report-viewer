import { readFileSync } from 'node:fs';
import path from 'node:path';

import Papa from 'papaparse';

import { PRICING } from '@/constants/pricing';
import type { CSVData } from '@/types/csv';
import { aggregateDailyConsumption } from '@/utils/dailyConsumption';
import { buildBillingMonthDates, enumerateDatesInclusive } from '@/utils/dateKeys';
import { normalizeRows } from '../helpers/normalizeRows';
import { buildUserDailyModelDataFromArtifacts } from '@/utils/ingestion/analytics';
import { selectDetailTimeline } from '@/utils/ingestion/DetailAggregator';
import { DetailPagesAggregator, selectUserDetails, selectBillingGroupDetails } from '@/utils/ingestion/DetailPagesAggregator';
import { aggregateProductCosts } from '@/utils/productCosts';
import { summarizeUserHeader } from '@/utils/userHeaderSummary';

import { buildUserHeaderSummary } from '../helpers/detailFixtures';
import {
  buildBillingArtifactsFromRows, buildDailyBucketsArtifactsFromRows, buildUsageArtifactsFromRows,
} from '../helpers/normalizedArtifacts';
import { buildUserConsumption } from '../helpers/consumptionReference';
import { makeNormalizedRow } from '../helpers/makeNormalizedRow';
import { makeModelDailyArtifacts } from '../helpers/modelDailyArtifacts';
import { aggregateRows } from '../helpers/aggregateRows';

const csv = readFileSync(path.join(process.cwd(), '__tests__/fixtures/detail-usage.csv'), 'utf8');
const rows = normalizeRows(Papa.parse<CSVData>(csv, { header: true, skipEmptyLines: true }).data);
const filters: { user?: string; organization?: string; costCenter?: string }[] = [
  { user: 'test-user-one' },
  { organization: 'test-org-one' },
  { costCenter: 'test-cost-center-one' },
  { organization: 'Unassigned' },
  { costCenter: 'Unassigned' },
];

const precomputed = aggregateRows(new DetailPagesAggregator(), rows);

describe('precomputed detail views', () => {
  it.each([false, true])('preserves incomplete image costs in user and group charts (image first: %s)', imageFirst => {
    const scope = { day: '2026-07-12', organization: 'test-org-one', costCenter: 'test-cost-center-one' };
    const text = makeNormalizedRow({ ...scope, discountAmount: 1, netAmount: 0 });
    const image = makeNormalizedRow({ ...scope, model: 'GPT Image 2.5 Flare', discountAmount: 2 });
    const otherUser = makeNormalizedRow({ ...scope, user: 'test-user-two', netAmount: 4 });
    const details = aggregateRows(new DetailPagesAggregator(), [
      ...(imageFirst ? [image, text] : [text, image]), otherUser,
    ]);
    const user = selectUserDetails(details, 'test-user-one');
    const other = selectUserDetails(details, 'test-user-two');
    const org = selectBillingGroupDetails(details, 'organization', 'test-org-one');
    const center = selectBillingGroupDetails(details, 'costCenter', 'test-cost-center-one');
    for (const scope of [user, org, center]) {
      expect(selectDetailTimeline(scope.details, '2026-07').dailyConsumption[11])
        .toEqual({ date: '2026-07-12', included: 3, additional: null });
    }
    expect(selectDetailTimeline(other.details, '2026-07').dailyConsumption[11])
      .toEqual({ date: '2026-07-12', included: 0, additional: 4 });
  });

  it('subtracts a negative image credit correction from group daily totals', () => {
    const scope = { day: '2026-07-12', organization: 'test-org-one', costCenter: 'test-cost-center-one' };
    const artifacts = aggregateRows(new DetailPagesAggregator(), [
      makeNormalizedRow({ ...scope, quantity: 5 }),
      makeNormalizedRow({ ...scope, model: 'GPT Image 2.5 Flare', quantity: -2 }),
    ]);
    for (const { details } of [
      selectBillingGroupDetails(artifacts, 'organization', 'test-org-one'),
      selectBillingGroupDetails(artifacts, 'costCenter', 'test-cost-center-one'),
    ]) {
      expect(details.dailyRows.map(row => row.quantity)).toEqual([3]);
      expect(details.productCosts.map(({ category, credits }) => [category, credits]))
        .toEqual([['Copilot', 5], ['Image Generation', -2]]);
    }
  });

  it('keeps image generation listed when its credits net to zero over the month', () => {
    const scope = { organization: 'test-org-one', model: 'GPT Image 2.5 Flare' };
    const artifacts = aggregateRows(new DetailPagesAggregator(), [
      makeNormalizedRow({ ...scope, day: '2026-07-12', quantity: 2 }),
      makeNormalizedRow({ ...scope, day: '2026-07-13', quantity: -2 }),
    ]);
    const { details } = selectBillingGroupDetails(artifacts, 'organization', 'test-org-one');
    expect(details.productCosts.map(({ category, credits }) => [category, credits])).toEqual([['Image Generation', 0]]);
    expect(details.dailyRows.map(row => row.products.map(({ credits }) => credits))).toEqual([[2], [-2]]);
  });

  it('does not create a USD chart for image usage in a token-only detail export', () => {
    const row = makeNormalizedRow({ day: '2026-07-12', model: 'GPT Image 2.5 Flare', imageOutputTokens: 1 });
    const artifacts = aggregateRows(new DetailPagesAggregator(), [row]);
    const { details } = selectUserDetails(artifacts, 'test-user-one');
    expect(selectDetailTimeline(details, '2026-07').dailyConsumption).toEqual([]);
  });

  it('keeps detail billing sums aligned with the canonical billing accumulator', () => {
    const billingRows = [
      makeNormalizedRow({
        date: '2026-07-12', day: '2026-07-12', model: 'test-model-one', quantity: 2,
        user: 'test-user-one', organization: 'test-org-one', costCenter: 'test-cost-center-one',
        grossAmount: 10, discountAmount: 2, netAmount: 8, aicQuantity: 5, aicGrossAmount: 10,
      }),
      makeNormalizedRow({
        date: '2026-07-12', day: '2026-07-12', model: 'test-model-one', quantity: 3,
        user: 'test-user-one', organization: 'test-org-one', costCenter: 'test-cost-center-one',
        grossAmount: 20, discountAmount: 3, netAmount: 17, aicGrossAmount: 20,
      }),
    ];
    const billing = buildBillingArtifactsFromRows(billingRows);
    const details = aggregateRows(new DetailPagesAggregator(), billingRows);
    const userDetails = selectUserDetails(details, 'test-user-one').details;
    const orgDetails = selectBillingGroupDetails(details, 'organization', 'test-org-one').details;
    const expectedUser = billing.userMap.get('test-user-one')!;
    const expectedCostCenter = billing.costCenterTotals.get('test-cost-center-one')!;
    const productTotals = userDetails.productCosts.reduce((total, product) => ({
      gross: total.gross + product.gross,
      discount: total.discount + product.discount,
      net: total.net + product.net,
      aicQuantity: total.aicQuantity + product.aicQuantity,
      aicGrossAmount: total.aicGrossAmount + product.aicGrossAmount,
    }), { gross: 0, discount: 0, net: 0, aicQuantity: 0, aicGrossAmount: 0 });

    expect(productTotals).toEqual({
      gross: billing.totals.gross,
      discount: billing.totals.discount,
      net: billing.totals.net,
      aicQuantity: billing.totals.aicQuantity,
      aicGrossAmount: billing.totals.aicGrossAmount,
    });
    expect(orgDetails.userRows).toEqual([
      expect.objectContaining({
        user: 'test-user-one', quantity: expectedUser.quantity, gross: expectedUser.gross,
        discount: expectedUser.discount, net: expectedUser.net, aicGrossAmount: expectedUser.aicGrossAmount,
      }),
    ]);
    expect(userDetails.costCenterCosts).toEqual([
      expect.objectContaining({
        name: 'test-cost-center-one', quantity: expectedCostCenter.quantity, gross: expectedCostCenter.gross,
        discount: expectedCostCenter.discount, net: expectedCostCenter.net,
        aicGrossAmount: expectedCostCenter.aicGrossAmount,
      }),
    ]);
    expect(userDetails.dailyModels).toEqual([
      expect.objectContaining({
        date: '2026-07-12', model: 'test-model-one', costCenter: 'test-cost-center-one',
        credits: 5, gross: billing.totals.gross, discount: billing.totals.discount,
        net: billing.totals.net, aicGrossAmount: billing.totals.aicGrossAmount,
      }),
    ]);
  });

  it.each(filters)('matches row-based view models for %j', filter => {
      const periodRows = rows;
      const selected = periodRows.filter(row =>
        (filter.user === undefined || row.user === filter.user) &&
        (filter.organization === undefined || (row.organization || 'Unassigned') === filter.organization) &&
        (filter.costCenter === undefined || (row.costCenter || 'Unassigned') === filter.costCenter));
      const data = filter.user
        ? selectUserDetails(precomputed, filter.user)
        : selectBillingGroupDetails(precomputed, filter.organization ? 'organization' : 'costCenter',
          (filter.organization ?? filter.costCenter)!);
      const { details } = data;
      const reportMonth = '2026-07';
      const modelDaily = makeModelDailyArtifacts(selected);
      expect(details.productCosts).toEqual(aggregateProductCosts(modelDaily.productCosts));
      if ('tokens' in data) expect({ ...details.consumption, tokens: data.tokens }).toEqual(buildUserConsumption(selected));
      expect(selectDetailTimeline(details, reportMonth).dailyConsumption)
        .toEqual(aggregateDailyConsumption(modelDaily.dailyConsumption, reportMonth));
      expect(summarizeUserHeader(details.header, PRICING.BUSINESS_AI_CREDIT_QUOTA, true))
        .toEqual(buildUserHeaderSummary(selected, PRICING.BUSINESS_AI_CREDIT_QUOTA, true));
      expect(details.totals).toEqual(selected.reduce((total, row) => ({
        quantity: total.quantity + row.quantity, gross: total.gross + (row.grossAmount ?? 0),
        discount: total.discount + (row.discountAmount ?? 0), net: total.net + (row.netAmount ?? 0),
        aicGrossAmount: total.aicGrossAmount + (row.aicGrossAmount ?? 0),
      }), { quantity: 0, gross: 0, discount: 0, net: 0, aicGrossAmount: 0 }));
      const activeDates = selected.map(row => row.day).sort();
      const dates = activeDates.length ? enumerateDatesInclusive(activeDates[0], activeDates.at(-1)!) : [];
      expect(details.dailyRows).toEqual(dates.map(date => {
        const products = aggregateProductCosts(makeModelDailyArtifacts(selected.filter(row => row.day === date)).productCosts);
        return {
          date, products,
          quantity: products.reduce((sum, product) => sum + product.credits, 0),
          gross: products.reduce((sum, product) => sum + product.gross, 0),
          discount: products.reduce((sum, product) => sum + product.discount, 0),
          net: products.reduce((sum, product) => sum + product.net, 0),
          aicGrossAmount: products.reduce((sum, product) => sum + product.aicGrossAmount, 0),
        };
      }));
      expect(details.userRows.map(row => row.user).sort())
        .toEqual([...new Set(selected.filter(row => !row.isUnattributedUsage).map(row => row.user))].sort());
      if (filter.user) {
        expect(selectDetailTimeline(details, reportMonth).userDailyData).toEqual(buildUserDailyModelDataFromArtifacts(
          buildDailyBucketsArtifactsFromRows(periodRows), buildUsageArtifactsFromRows(periodRows), filter.user));
      }
    },
  );

  it('combines complete cache counts across cost centers without treating missing counts as zero', () => {
    const { details } = selectUserDetails(precomputed, 'test-user-one');
    expect(details.dailyModels.filter(row => row.date === '2026-07-10')).toEqual([
      expect.objectContaining({ credits: 2, rowSpan: 2, isFirstInDate: true,
        cacheSuccessRate: { percent: 60, reportedRows: 2, totalRows: 3 } }),
      expect.objectContaining({ credits: 4, rowSpan: 2, isFirstInDate: false,
        cacheSuccessRate: { percent: 60, reportedRows: 2, totalRows: 3 } }),
    ]);
    expect(details.dailyModels.find(row => row.date === '2026-07-01')?.cacheSuccessRate).toBeUndefined();
    const timeline = selectDetailTimeline(details, '2026-07').userDailyData;
    expect(timeline.map(row => row.date)).toEqual(buildBillingMonthDates('2026-07'));
    expect(timeline.find(row => row.date === '2026-07-01')?.totalCumulative).toBe(4);
    expect(timeline.find(row => row.date === '2026-07-31')?.totalCumulative).toBe(16);
  });

  it('keeps token-only exports usable and rejects missing detail scopes', () => {
    const tokenCsv = 'date,username,sku,model,quantity,input\n2026-07-01,test-user-one,copilot_ai_credit,test-model-one,1,20';
    const tokenRows = normalizeRows(Papa.parse<CSVData>(tokenCsv, { header: true }).data);
    const artifacts = aggregateRows(new DetailPagesAggregator(), tokenRows);
    const { details, tokens } = selectUserDetails(artifacts, 'test-user-one');
    expect(details.hasBillingData).toBe(false);
    expect(summarizeUserHeader(details.header, 'unknown', false).totalCost).toBeNull();
    expect(tokens.totals.inputTokens).toBe(20);
    expect(() => selectUserDetails(artifacts, 'test-user-two')).toThrow('Missing precomputed details');
    expect(() => selectBillingGroupDetails(artifacts, 'organization', 'test-org-two')).toThrow('Missing precomputed details');
  });

  it('rejects overflowing user token totals across different day/model buckets during ingestion', () => {
    const accumulator = new DetailPagesAggregator();
    accumulator.onRow({ ...rows[0], inputTokens: Number.MAX_SAFE_INTEGER });
    expect(() => accumulator.onRow({ ...rows[0], day: '2026-07-11', model: 'test-model-two', inputTokens: 1 }))
      .toThrow('overflowing detail token total');
    expect(() => accumulator.finalize()).toThrow('overflowing detail token total');
  });
});
