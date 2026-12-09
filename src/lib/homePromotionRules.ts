import { hasActivePriceListCampaign, type PriceListCampaign } from './priceListPromotion';
/** Regras únicas para a vitrine automática de produtos em promoção. */
export interface HomePromotionCandidate {
  active?: boolean;
  price?: number | string;
  promoPrice?: number | string | null;
  promotionalPrice?: number | string | null;
  stock?: number | string;
  images?: Array<{ url?: string }>;
  imageUrl?: string;
  imageThumb?: string;
  thumbnailUrl?: string;
  mainImage?: string;
  extras?: { showInCatalog?: boolean };
}

export function validHomePromoPrice(product: HomePromotionCandidate): number | null {
  const original = Number(product.price);
  if (!Number.isFinite(original) || original <= 0) return null;
  // Dados antigos podem manter um dos campos em zero; usar o preço válido.
  for (const candidate of [product.promoPrice, product.promotionalPrice]) {
    const promotional = Number(candidate);
    if (Number.isFinite(promotional) && promotional > 0 && promotional < original) {
      return promotional;
    }
  }
  return null;
}

export function hasRegisteredHomeImage(product: HomePromotionCandidate): boolean {
  return (product.images || []).some(image => typeof image?.url === 'string' && image.url.trim() !== '') ||
    [product.imageUrl, product.imageThumb, product.thumbnailUrl, product.mainImage]
      .some(url => typeof url === 'string' && url.trim() !== '');
}

export function isEligibleHomePromotionCandidate(product: HomePromotionCandidate): boolean {
  if (product.active !== true || product.extras?.showInCatalog === false) return false;
  if (!Number.isFinite(Number(product.stock)) || Number(product.stock) <= 0) return false;
  return hasRegisteredHomeImage(product);
}

export function isEligibleHomePromotion(product: HomePromotionCandidate): boolean {
  return isEligibleHomePromotionCandidate(product) && validHomePromoPrice(product) !== null;
}

export function isEligibleAnyHomePromotion(
  product: HomePromotionCandidate & { id?: string }, campaigns: PriceListCampaign[]
): boolean {
  return isEligibleHomePromotionCandidate(product) && (
    validHomePromoPrice(product) !== null ||
    (!!product.id && hasActivePriceListCampaign(campaigns, product.id, Number(product.price)))
  );
}

/** A origem automática promocional nunca obedece ao limite visual da seção. */
export function applyHomeSectionLimit<T>(products: T[], source: string, limit: number): T[] {
  return source === 'promo' || !Number.isFinite(limit) || limit <= 0
    ? products
    : products.slice(0, Math.floor(limit));
}
