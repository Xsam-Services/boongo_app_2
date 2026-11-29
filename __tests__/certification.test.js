import { activationBody, isPremiumUser, validPlans } from '../src/utils/certification';
import { purchaseUrl } from '../src/utils/payment';

describe('certification', () => {
  test('targets the activation route of the user', () => {
    expect(purchaseUrl('https://boongo7.com/api/', 42, { kind: 'certification', id: 6 })).toBe(
      'https://boongo7.com/api/user/42/premium/activate',
    );
  });

  test('sends the pack duration as months and the FlexPay type', () => {
    expect(activationBody({ months: 6, method: 'mobile', phone: '+243812345678', channel: 'M-Pesa', appUrl: 'https://boongo7.com' })).toEqual({
      months: 6, type: 1, phone: '+243812345678', channel: 'M-Pesa', app_url: 'https://boongo7.com',
    });
    expect(activationBody({ months: '12', method: 'card', phone: '+243', channel: 'Carte bancaire' })).toEqual({
      months: 12, type: 2, phone: null, channel: 'Carte bancaire', app_url: null,
    });
  });

  test('keeps valid packs sorted by duration', () => {
    const plans = validPlans([
      { pricing_id: 2, duration: 12, price: 9.99 },
      { pricing_id: 1, duration: 6, price: '4.99' },
      { pricing_id: 3, duration: 0, price: 1 },
      { pricing_id: 4, duration: 3, price: 'abc' },
    ]);
    expect(plans.map(p => p.pricing_id)).toEqual([1, 2]);
    expect(validPlans({ 6: {} })).toEqual([]);
  });

  test('reads the premium flag, or the expiry date as a fallback', () => {
    expect(isPremiumUser({ is_premium: true })).toBe(true);
    expect(isPremiumUser({ is_premium: false, premium_expires_at: '2999-01-01 00:00:00' })).toBe(false);
    expect(isPremiumUser({ premium_expires_at: '2999-01-01 00:00:00' })).toBe(true);
    expect(isPremiumUser({ premium_expires_at: '2000-01-01 00:00:00' })).toBe(false);
    expect(isPremiumUser(null)).toBe(false);
  });
});
