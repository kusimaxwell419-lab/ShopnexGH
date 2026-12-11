import { Product } from '../types/store';

export const GROUP_BUY_DISCOUNT_PCT = 12;

/**
 * Computes the 2-person Pinduoduo-style Group Buy price (12% off, rounded to nearest GH₵).
 */
export function getGroupPriceGhs(priceGhs: number): number {
  if (!Number.isFinite(priceGhs) || priceGhs <= 0) return 0;
  return Math.max(1, Math.round(priceGhs * (1 - GROUP_BUY_DISCOUNT_PCT / 100)));
}

/**
 * Computes savings in GH₵ when choosing Group Buy over Solo price.
 */
export function getGroupSavingsGhs(priceGhs: number): number {
  return Math.max(0, Math.round(priceGhs - getGroupPriceGhs(priceGhs)));
}

/**
 * Computes total percentage off versus compareAtGhs (or solo price if no compareAt).
 */
export function getBestDiscountPct(product: Product): number {
  const groupPrice = getGroupPriceGhs(product.priceGhs);
  const anchor =
    product.compareAtGhs && product.compareAtGhs > product.priceGhs
      ? product.compareAtGhs
      : product.priceGhs;
  if (anchor <= 0) return GROUP_BUY_DISCOUNT_PCT;
  return Math.max(
    GROUP_BUY_DISCOUNT_PCT,
    Math.round(((anchor - groupPrice) / anchor) * 100),
  );
}

/**
 * Deterministic activity summary derived from product reviewCount.
 */
export function getSoldSummary(product: Product): string {
  const approxOrders = Math.max(12, product.reviewCount * 3 + 9);
  if (approxOrders >= 1000) {
    return `${(approxOrders / 1000).toFixed(1)}k+ bought`;
  }
  return `${approxOrders}+ bought`;
}

/**
 * Deterministic local team label for the 2-person group buy invite card.
 */
export function getOpenTeamCity(productId: string): string {
  const cities = ['Accra', 'Kumasi', 'Tema', 'Takoradi', 'Cape Coast', 'Tamale', 'East Legon', 'Spintex'];
  let hash = 0;
  for (let i = 0; i < productId.length; i += 1) {
    hash = (hash * 31 + productId.charCodeAt(i)) >>> 0;
  }
  return cities[hash % cities.length];
}
