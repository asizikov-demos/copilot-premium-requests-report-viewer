/**
 * FeatureUsageAggregator
 * ---------------------------------
 * Streams rows and accumulates usage for specialized Copilot features:
 *  - Code Review (model name contains 'code review')
 *  - Coding Agent (coding_agent_ai_credit SKU or matching model name)
 *  - Spark (product/sku fields via isSparkProduct)
 *  - Code Quality (product/sku fields via isCodeQualityProduct)
 *
 * Output artifacts provide O(1) access to:
 *  - featureTotals: total AI-credit quantities per feature
 *  - featureUsers: distinct user sets per feature
 *
 * This replaces on-render O(R) scans with incremental O(1) updates during ingestion.
 */
import {
  Aggregator, AggregatorContext, FeatureUsageArtifacts, getUserIdentityKey, hasUserAttribution, NormalizedRow,
} from './types';
import {
  isCodeQualityProduct, isCodeReviewModel, isCodingAgentModel, isImageGenerationUsage, isSparkProduct,
} from '@/utils/productClassification';
export class FeatureUsageAggregator implements Aggregator<FeatureUsageArtifacts> {
  readonly id = 'featureUsage';

  private codeReviewTotal = 0;
  private codingAgentTotal = 0;
  private sparkTotal = 0;
  private codeQualityTotal = 0;
  private unattributedCodeReviewTotal = 0;
  private unattributedCodeQualityTotal = 0;
  private appTotals?: FeatureUsageArtifacts['featureTotals'];

  private codeReviewUsers = new Set<string>();
  private codingAgentUsers = new Set<string>();
  private sparkUsers = new Set<string>();
  private codeQualityUsers = new Set<string>();

  init(_ctx: AggregatorContext): void {
    void _ctx;
    this.codeReviewTotal = 0;
    this.codingAgentTotal = 0;
    this.sparkTotal = 0;
    this.codeQualityTotal = 0;
    this.unattributedCodeReviewTotal = 0;
    this.unattributedCodeQualityTotal = 0;
    this.appTotals = undefined;
    this.codeReviewUsers.clear();
    this.codingAgentUsers.clear();
    this.sparkUsers.clear();
    this.codeQualityUsers.clear();
  }

  onRow(row: NormalizedRow, _ctx: AggregatorContext): void {
    void _ctx;
    const qty = row.quantity;
    const userKey = getUserIdentityKey(row);
    const isUser = hasUserAttribution(row);
    const appTotals = row.app_client_id === undefined ? undefined
      : (this.appTotals ??= { codeReview: 0, codingAgent: 0, spark: 0, codeQuality: 0 });
    // Image generation is its own product, even when billed under another feature's product or SKU.
    if (isImageGenerationUsage(row.model, row.sku)) return;

    if (isCodeReviewModel(row.model)) {
      this.codeReviewTotal += qty;
      if (isUser) {
        this.codeReviewUsers.add(userKey);
      } else if (appTotals) {
        appTotals.codeReview += qty;
      } else {
        this.unattributedCodeReviewTotal += qty;
      }
    }
    if (isCodingAgentModel(row.model, row.sku)) {
      this.codingAgentTotal += qty;
      if (isUser) this.codingAgentUsers.add(userKey);
      if (appTotals) appTotals.codingAgent += qty;
    }

    if (isSparkProduct(row.product, row.sku)) {
      this.sparkTotal += qty;
      if (isUser) this.sparkUsers.add(userKey);
      if (appTotals) appTotals.spark += qty;
    }

    if (isCodeQualityProduct(row.product, row.sku)) {
      const codeQualityQty = row.billingQuantity ?? qty;
      this.codeQualityTotal += codeQualityQty;
      if (isUser && row.user) {
        this.codeQualityUsers.add(userKey);
      } else if (appTotals) {
        appTotals.codeQuality += codeQualityQty;
      } else {
        this.unattributedCodeQualityTotal += codeQualityQty;
      }
    }
  }

  finalize(_ctx: AggregatorContext): FeatureUsageArtifacts {
    void _ctx;
    return {
      featureTotals: {
        codeReview: this.codeReviewTotal,
        codingAgent: this.codingAgentTotal,
        spark: this.sparkTotal,
        codeQuality: this.codeQualityTotal
      },
      featureUsers: {
        codeReview: this.codeReviewUsers,
        codingAgent: this.codingAgentUsers,
        spark: this.sparkUsers,
        codeQuality: this.codeQualityUsers
      },
      ...(this.appTotals ? { appTotals: this.appTotals } : {}),
      specialTotals: {
        unattributedCodeReview: this.unattributedCodeReviewTotal,
        unattributedCodeQuality: this.unattributedCodeQualityTotal
      }
    };
  }
}
