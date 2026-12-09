import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Product } from './productService';
import { isEligibleHomePromotion, validHomePromoPrice, isEligibleHomePromotionCandidate } from '../lib/homePromotionRules';
import type { Promotion } from './promotionService';
import { localShopDate } from '../lib/priceListPromotion';

/**
 * Busca TODAS as promoções elegíveis, independentemente da paginação de produtos
 * comuns da Home. Consultas de campo simples evitam índices compostos novos.
 * A deduplicação atende produtos que tenham os dois nomes de preço cadastrados.
 */
export async function fetchEligibleHomePromotions(): Promise<Product[]> {
  const [modernSnap, legacySnap, campaignSnap] = await Promise.all([
    getDocs(query(collection(db, 'products'), where('promoPrice', '>', 0))),
    getDocs(query(collection(db, 'products'), where('promotionalPrice', '>', 0))),
    getDocs(collection(db, 'promotions'))
  ]);
  // Include scheduled campaign products in the home cache in advance.
  // Visibility/price are decided LIVE by the promotion hook on their dates.
  const isoDay = localShopDate();
  const campaignIds = new Set<string>();
  campaignSnap.docs.forEach(d => {
    const promo = d.data() as Promotion;
    if (promo.active && promo.type === 'price_list' && (!promo.endDate || promo.endDate >= isoDay)) {
      promo.priceItems?.forEach(item => campaignIds.add(item.productId));
    }
  });
  const candidates = new Map<string, Product>();
  [...modernSnap.docs, ...legacySnap.docs].forEach(snapshot => {
    const product = { id: snapshot.id, ...snapshot.data() } as Product;
    if (isEligibleHomePromotion(product)) {
      // Padroniza para o formato utilizado pelas vitrines e pelo carrinho.
      candidates.set(snapshot.id, { ...product, promoPrice: validHomePromoPrice(product)! });
    }
  });
  // Important: Firestore list queries above do not find a product whose only
  // promotion is a dated price-list campaign.
  await Promise.all([...campaignIds].filter(id => !candidates.has(id)).map(async id => {
    try {
      const snapshot = await getDoc(doc(db, 'products', id));
      if (snapshot.exists()) {
        const product = { id: snapshot.id, ...snapshot.data() } as Product;
        if (isEligibleHomePromotionCandidate(product)) candidates.set(id, product);
      }
    } catch (error) {
      console.warn('Could not load scheduled campaign product', id, error);
    }
  }));
  return [...candidates.values()];
}
