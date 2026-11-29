/**
 * Convertit un montant renvoyé par l'API en nombre.
 * Les anciennes versions de l'API formataient les prix (« 2 500 », « 2,500 »),
 * ce qui donnait NaN avec Number() dès 1 000.
 */
export const toAmount = value => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (value == null) return NaN;
  let text = String(value).replace(/[\s  ]/g, '');
  if (!text) return NaN;
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text)) text = text.replace(/,/g, '');
  else text = text.replace(',', '.');
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : NaN;
};

/** Taux de change exploitable, sinon null. */
export const toRate = value => {
  const rate = toAmount(value);
  return Number.isFinite(rate) && rate > 0 ? rate : null;
};
