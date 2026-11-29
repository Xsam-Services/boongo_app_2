import { toAmount } from './price';

// Certification du compte (premium). Routes : GET /user/premium/pricing,
// GET /user/{id}/premium, GET /user/{id}/premium/days-remaining,
// POST /user/{id}/premium/activate (months = « duration » du pack).

export const ENDING_SOON_DAYS = 7;

// Packs valides (durée en mois > 0, prix numérique), triés par durée.
export const validPlans = data =>
  (Array.isArray(data) ? data : [])
    .filter(plan => plan && Number.isInteger(Number(plan.duration)) && Number(plan.duration) > 0 && Number.isFinite(toAmount(plan.price)))
    .sort((a, b) => Number(a.duration) - Number(b.duration));

// Le backend expose is_premium dans l'utilisateur ; repli sur la date de fin.
export const isPremiumUser = user => {
  if (!user) return false;
  if (typeof user.is_premium === 'boolean') return user.is_premium;
  const end = user.premium_expires_at ? new Date(String(user.premium_expires_at).replace(' ', 'T')) : null;
  return Boolean(end && !Number.isNaN(end.getTime()) && end.getTime() > Date.now());
};

// Corps de l'activation : type 1 = mobile money, 2 = carte.
export const activationBody = ({ months, method, phone, channel, appUrl }) => ({
  months: Number(months),
  type: method === 'card' ? 2 : 1,
  phone: method === 'card' ? null : phone || null,
  channel,
  app_url: appUrl || null,
});
