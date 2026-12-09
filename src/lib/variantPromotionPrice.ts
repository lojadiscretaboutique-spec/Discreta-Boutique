/**
 * A variant inherits the catalog promotion set on its parent product when it
 * has no valid promotional price of its own. A campaign-specific final price
 * is evaluated separately by calculateProductPrice, using the variant ID.
 * Neither price nor stock is written back to Firestore by this helper.
 */
export function resolveVariantCatalogPromoPrice(
  parentPromoPrice: number | null | undefined,
  variantPromoPrice: number | null | undefined,
  variantListPrice: number
): number | undefined {
  const listPrice = Number(variantListPrice);
  if (!Number.isFinite(listPrice) || listPrice <= 0) return undefined;

  const validPromo = (value: number | null | undefined): number | undefined => {
    if (value === undefined || value === null) return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 && parsed < listPrice ? parsed : undefined;
  };

  return validPromo(variantPromoPrice) ?? validPromo(parentPromoPrice);
}
