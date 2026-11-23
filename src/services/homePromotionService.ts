import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Product } from './productService';
import { isEligibleHomePromotion, validHomePromoPrice } from '../lib/homePromotionRules';

/**
 * Busca TODAS as promoções elegíveis, independentemente da paginação de produtos
 * comuns da Home. Consultas de campo simples evitam índices compostos novos.
 * A deduplicação atende produtos que tenham os dois nomes de preço cadastrados.
 */
export async function fetchEligibleHomePromotions(): Promise<Product[]> {
  const [modernSnap, legacySnap] = await Promise.all([
    getDocs(query(collection(db, 'products'), where('promoPrice', '>', 0))),
    getDocs(query(collection(db, 'products'), where('promotionalPrice', '>', 0)))
  ]);
  const candidates = new Map<string, Product>();
  [...modernSnap.docs, ...legacySnap.docs].forEach(snapshot => {
    const product = { id: snapshot.id, ...snapshot.data() } as Product;
    if (isEligibleHomePromotion(product)) {
      // Padroniza para o formato utilizado pelas vitrines e pelo carrinho.
      candidates.set(snapshot.id, { ...product, promoPrice: validHomePromoPrice(product)! });
    }
  });
  return [...candidates.values()];
}
