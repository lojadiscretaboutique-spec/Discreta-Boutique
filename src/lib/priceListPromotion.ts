/** Price-list campaigns keep their prices in promotions/{id}, never in products/{id}.
 * Dates are YYYY-MM-DD in the shop's local calendar (inclusive on both ends).
 */
export interface PriceListItem {
  productId: string;
  variantId?: string;
  salePrice: number;
}

export interface PriceListCampaign {
  id?: string;
  active: boolean;
  type: string;
  priority: number;
  startDate?: string;
  endDate?: string;
  priceItems?: PriceListItem[];
}

export function localShopDate(now = new Date()): string {
  // Campaign dates are those of the shop (Icó/CE), not the visitor's timezone.
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Fortaleza', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  const parts = Object.fromEntries(formatter.formatToParts(now).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function isCampaignActive(campaign: Pick<PriceListCampaign, 'active' | 'startDate' | 'endDate'>, now = new Date()): boolean {
  if (!campaign.active) return false;
  const today = localShopDate(now);
  return (!campaign.startDate || campaign.startDate <= today) &&
    (!campaign.endDate || campaign.endDate >= today);
}

/** Does not allow a product-wide item to overwrite a variant-specific item in the same campaign. */
export function matchCampaignPriceItem(items: PriceListItem[] | undefined, productId: string, variantId?: string): PriceListItem | undefined {
  if (!Array.isArray(items)) return undefined;
  const exact = variantId ? items.find(item => item.productId === productId && item.variantId === variantId) : undefined;
  return exact || items.find(item => item.productId === productId && !item.variantId);
}

/** An explicit campaign price wins over standard catalog discounts; overlapping campaigns
 * select the highest priority, then the lower price on a tie. Never stack price reductions.
 */
export function resolvePriceListCampaign(
  campaigns: PriceListCampaign[], productId: string, listPrice: number, variantId?: string
): { price: number; campaign: PriceListCampaign } | null {
  if (!(Number.isFinite(listPrice) && listPrice > 0)) return null;
  const matches = campaigns.flatMap(campaign => {
    if (campaign.type !== 'price_list' || !isCampaignActive(campaign)) return [];
    const item = matchCampaignPriceItem(campaign.priceItems, productId, variantId);
    const price = Number(item?.salePrice);
    return item && Number.isFinite(price) && price > 0 && price < listPrice
      ? [{ price, campaign }] : [];
  });
  matches.sort((a, b) => (Number(b.campaign.priority) || 0) - (Number(a.campaign.priority) || 0) || a.price - b.price);
  return matches[0] || null;
}

/** Eligible for a promotional Home section (uses the *current* campaign dates). */
export function hasActivePriceListCampaign(campaigns: PriceListCampaign[], productId: string, listPrice: number): boolean {
  return campaigns.some(campaign => campaign.type === 'price_list' && isCampaignActive(campaign) &&
    Array.isArray(campaign.priceItems) && campaign.priceItems.some(item =>
      item.productId === productId && Number.isFinite(Number(item.salePrice)) &&
      Number(item.salePrice) > 0 && (!!item.variantId || Number(item.salePrice) < listPrice)
    ));
}

export function normalizeProductSearch(value: unknown): string {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
