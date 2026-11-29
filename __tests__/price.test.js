import { toAmount, toRate } from '../src/utils/price';
import { formatPaymentAmount } from '../src/utils/payment';

describe('toAmount', () => {
  it.each([
    [2500, 2500], ['2500', 2500], ['2 500', 2500], ['2 500', 2500], ['2,500', 2500],
    ['1,234,567', 1234567], ['12.5', 12.5], ['12,5', 12.5], ['0.00036', 0.00036],
  ])('%p -> %p', (input, expected) => expect(toAmount(input)).toBe(expected));
  it.each([null, undefined, '', 'abc', NaN])('%p -> NaN', input => expect(toAmount(input)).toBeNaN());
});

describe('toRate', () => {
  it('refuse les taux nuls ou invalides', () => {
    expect(toRate(0)).toBeNull();
    expect(toRate(null)).toBeNull();
    expect(toRate('2 800')).toBe(2800);
  });
});

it('formatPaymentAmount ne produit plus NaN pour un prix formaté', () => {
  expect(formatPaymentAmount('2 500', 'CDF')).not.toMatch(/NaN/);
});
