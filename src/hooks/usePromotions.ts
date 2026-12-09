import { useState, useEffect, useCallback, useMemo } from 'react';
import type { Promotion } from '../services/promotionService';
import { visualHomeService } from '../services/visualHomeService';
import { categoryService, Category } from '../services/categoryService';
import { isProductInCategory } from '../utils/categoryUtils';
import { Product } from '../services/productService';
import { onSnapshot, collection } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { isCampaignActive, resolvePriceListCampaign } from '../lib/priceListPromotion';

export function usePromotions() {
  const [allPromotions, setAllPromotions] = useState<Promotion[]>([]);
  const [clock, setClock] = useState(() => Date.now());
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [limitedPromoPrices, setLimitedPromoPrices] = useState<Record<string, number>>({});

  useEffect(() => {
    let disposed = false;
    const unsubscribe = onSnapshot(collection(db, 'promotions'), snapshot => {
      if (disposed) return;
      setAllPromotions(snapshot.docs.map(d => ({ id: d.id, ...d.data() }) as Promotion));
      setLoading(false);
    }, err => {
      console.error('Error subscribing to promotions:', err);
      if (!disposed) setLoading(false);
    });
    const timer = window.setInterval(() => setClock(Date.now()), 60_000);
    const onFocus = () => setClock(Date.now());
    window.addEventListener('focus', onFocus);
    async function loadAdditionalSettings() {
      try {
        const cats = await categoryService.listCategories();
        if (!disposed) setAllCategories(cats);
        // Fetch visual schedule settings to resolve active 'limited_promo' prices
        try {
          const visualData = await visualHomeService.getFullHomeStructure();
          const pricesMap: Record<string, number> = {};
          if (visualData && visualData.settings) {
            Object.values(visualData.settings).forEach((s: any) => {
              if (s.active && s.source === 'limited_promo') {
                const sched = visualData.schedules?.[s.id];
                let isSchedActive = true;
                if (sched?.hasSchedule) {
                  const currentDate = new Date();
                  if (sched.startDate) {
                    const startStr = `${sched.startDate}T${sched.startTime || '00:00'}:00`;
                    if (currentDate < new Date(startStr)) {
                      isSchedActive = false;
                    }
                  }
                  if (sched.endDate) {
                    const endStr = `${sched.endDate}T${sched.endTime || '23:59'}:59`;
                    if (currentDate > new Date(endStr)) {
                      isSchedActive = false;
                    }
                  }
                }
                if (isSchedActive && s.promoPrices) {
                  Object.entries(s.promoPrices).forEach(([prodId, pVal]) => {
                    const numVal = Number(pVal);
                    if (numVal > 0) {
                      if (!pricesMap[prodId] || numVal < pricesMap[prodId]) {
                        pricesMap[prodId] = numVal;
                      }
                    }
                  });
                }
              }
            });
          }
          if (!disposed) setLimitedPromoPrices(pricesMap);
        } catch (vErr) {
          console.warn("Could not load limited_promo structure prices:", vErr);
        }
      } catch (e) {
        console.error("Error loading promotions:", e);
      }
    }

    loadAdditionalSettings();
    return () => {
      disposed = true;
      unsubscribe();
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const activePromotions = useMemo(() => allPromotions.filter(p => isCampaignActive(p, new Date(clock))), [allPromotions, clock]);

  const calculateProductPrice = useCallback((product: { id: string; categoryId: string; categoryIds?: string[], price: number; promoPrice?: number; variantId?: string }) => {
    const tablePrice = Number(product.price) || 0;

    // Check if there is an active custom limited promo price for this product ID
    const customPrice = limitedPromoPrices[product.id];
    const basePromoPrice = (customPrice !== undefined && customPrice > 0) ? customPrice : product.promoPrice;

    const catalogDiscount = (basePromoPrice && basePromoPrice < product.price) ? (product.price - basePromoPrice) : 0;
    
    let bestDiscount = catalogDiscount;
    let finalPrice = (basePromoPrice && basePromoPrice < product.price) ? basePromoPrice : product.price;
    let appliedPromo: Promotion | null = null;
    let isFreeShipping = false;

    // A campaign has an explicit FINAL selling price. It does not stack with
    // percentage/fixed discounts or catalog promoPrice.
    const priceListMatch = resolvePriceListCampaign(activePromotions, product.id, tablePrice, product.variantId);
    if (priceListMatch) {
      return {
        price: priceListMatch.price,
        originalPrice: tablePrice,
        promotion: priceListMatch.campaign as Promotion,
        isFreeShipping: activePromotions.some(p => p.type === 'free_shipping' && (
          p.scope === 'all' ||
          (p.scope === 'products' && p.targetIds?.includes(product.id)) ||
          (p.scope === 'categories' && p.targetIds?.some(catId => isProductInCategory(product as any, catId, allCategories)))
        ))
      };
    }

    // 2. Sort by priority
    const sorted = [...activePromotions].sort((a, b) => b.priority - a.priority);

    for (const promo of sorted) {
      // Check scope
      let inScope = false;
      if (promo.scope === 'all') inScope = true;
      if (promo.scope === 'categories' && promo.targetIds?.some(catId => isProductInCategory(product as any, catId, allCategories))) inScope = true;
      if (promo.scope === 'products' && promo.targetIds?.includes(product.id)) inScope = true;

      if (!inScope) continue;

      if (promo.type === 'price_list' || promo.type === 'gift_with_purchase') continue;

      if (promo.type === 'free_shipping') {
        isFreeShipping = true;
        // Continue to see if there's also a discount
        continue;
      }

      // Calculate discount in relation to table price (product.price)
      let promoDiscount = 0;
      if (promo.type === 'percentage') {
        promoDiscount = tablePrice * (promo.value / 100);
      } else if (promo.type === 'fixed') {
        promoDiscount = promo.value;
      }

      // If the marketing promo discount is strictly greater than the catalog/previous discount, prioritize it
      if (promoDiscount > bestDiscount) {
        bestDiscount = promoDiscount;
        finalPrice = tablePrice - promoDiscount;
        appliedPromo = promo;
      }
    }

    return {
      price: Math.max(0, finalPrice),
      originalPrice: tablePrice,
      promotion: appliedPromo,
      isFreeShipping
    };
  }, [limitedPromoPrices, activePromotions, allCategories]);

  return useMemo(() => ({ activePromotions, calculateProductPrice, loading }), [activePromotions, calculateProductPrice, loading]);
}
