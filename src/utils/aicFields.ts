import { PRICING } from '@/constants/pricing';
import type { BillingUserTotals } from '@/utils/ingestion/types';

interface AicFields {
  aicQuantity?: number;
  aicGrossAmount?: number;
}

export function getEffectiveAicQuantity(row: AicFields): number {
  const quantity = typeof row.aicQuantity === 'number' ? row.aicQuantity : 0;
  const quantityDerivedFromGross = typeof row.aicGrossAmount === 'number'
    ? row.aicGrossAmount / PRICING.AI_CREDIT_USD_VALUE
    : 0;

  return Math.max(quantity, quantityDerivedFromGross);
}

export function getBilledAccountCredits(account: BillingUserTotals): number {
  // Do not apply the legacy gross-to-credit fallback to totals that include image generation.
  return account.appClientId !== undefined || account.hasImageGenerationUsage
    ? account.quantity
    : getEffectiveAicQuantity(account);
}
