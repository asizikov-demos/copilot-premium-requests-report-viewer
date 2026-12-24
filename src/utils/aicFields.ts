import { PRICING } from '@/constants/pricing';

/** The larger of the reported AI Credits and the credits implied by the gross amount. */
export function getEffectiveAicQuantity(quantity: number | undefined, grossAmount: number | undefined): number {
  const quantityDerivedFromGross = typeof grossAmount === 'number'
    ? grossAmount / PRICING.AI_CREDIT_USD_VALUE
    : 0;

  return Math.max(quantity ?? 0, quantityDerivedFromGross);
}
