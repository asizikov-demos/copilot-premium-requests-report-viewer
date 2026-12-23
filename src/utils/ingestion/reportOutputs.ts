import type { AggregatorId, OutputsFor } from './registry';

export const REPORT_AGGREGATOR_IDS = [
  'quota', 'usage', 'dailyBuckets', 'featureUsage', 'billing', 'billingPages', 'tokens', 'modelDaily', 'detailPages',
] as const satisfies readonly AggregatorId[];

type ReportAggregatorId = (typeof REPORT_AGGREGATOR_IDS)[number];

export type ReportOutputs = OutputsFor<ReportAggregatorId>;

/** The report can render without billing columns or token counts; every other output is required. */
type OptionalReportOutput = 'billing' | 'tokens';
type RequiredReportOutput = Exclude<ReportAggregatorId, OptionalReportOutput>;

export type ReportArtifacts = { [Id in RequiredReportOutput]: NonNullable<ReportOutputs[Id]> }
  & Pick<ReportOutputs, OptionalReportOutput>;

function requireOutput<Id extends RequiredReportOutput>(outputs: ReportOutputs, id: Id): NonNullable<ReportOutputs[Id]> {
  const output = outputs[id];
  if (output == null) throw new Error(`Missing or invalid ${id} output in ingestion result`);
  return output;
}

/**
 * The single runtime check on a finished report. Outputs arrive from the ingestion worker by
 * structured clone and are typed by the worker protocol; the only variance left at runtime is an
 * aggregator whose `finalize` threw and produced `null`.
 */
export function requireReportOutputs(outputs: ReportOutputs): ReportArtifacts {
  return {
    detailPages: requireOutput(outputs, 'detailPages'),
    billingPages: requireOutput(outputs, 'billingPages'),
    quota: requireOutput(outputs, 'quota'),
    usage: requireOutput(outputs, 'usage'),
    dailyBuckets: requireOutput(outputs, 'dailyBuckets'),
    featureUsage: requireOutput(outputs, 'featureUsage'),
    modelDaily: requireOutput(outputs, 'modelDaily'),
    billing: outputs.billing,
    tokens: outputs.tokens,
  };
}
