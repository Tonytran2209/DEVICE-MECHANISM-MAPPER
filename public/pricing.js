export const PRICE_VERSION = 'flearning-calculator-2026-12-03';
export const PRICE_SOURCE = 'https://flearningstudio.com/animation-cost-calculator/';
// Snapshot of the public calculator pricingData and addonsData, retrieved 2026-12-03.
export const RATES = {
  'Motion graphics': { Standard: [1500,1000,1500], Premium: [2000,1500,2500] },
  '2D character': { Standard: [1500,1300,1700], Premium: [2000,1700,2500] },
  '3D': { Standard: [2000,3500,6000], Premium: [3000,6000,10000] }
};
export function estimate(style, detail, minutes, script = true, voice = true) {
  const rate = RATES[style]?.[detail];
  if (!rate || !Number.isInteger(minutes) || minutes < 1 || minutes > 10) throw new Error('Invalid calculator options');
  const [concept, low, high] = rate;
  return { low: concept + minutes * (low + (script ? 170 : 0) + (voice ? 100 : 0)), high: concept + minutes * (high + (script ? 250 : 0) + (voice ? 150 : 0)), currency: 'USD', version: PRICE_VERSION, source: PRICE_SOURCE };
}
export const money = n => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
