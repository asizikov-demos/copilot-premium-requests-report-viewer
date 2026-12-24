import { getEffectiveAicQuantity } from '@/utils/aicFields';

describe('getEffectiveAicQuantity', () => {
  it('uses the larger value when gross amount implies more credits than quantity', () => {
    expect(getEffectiveAicQuantity(5, 0.5)).toBe(50);
  });

  it('preserves quantity when it is larger than the value derived from gross amount', () => {
    expect(getEffectiveAicQuantity(75, 0.5)).toBe(75);
  });

  it('falls back to gross amount or zero when quantity is absent', () => {
    expect(getEffectiveAicQuantity(undefined, 0.25)).toBe(25);
    expect(getEffectiveAicQuantity(undefined, undefined)).toBe(0);
  });
});
