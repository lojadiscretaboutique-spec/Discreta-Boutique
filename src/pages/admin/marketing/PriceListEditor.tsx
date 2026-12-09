import { useMemo, useRef, useState } from 'react';
import { Barcode, Trash2, Plus, AlertTriangle } from 'lucide-react';
import { Input } from '../../../components/ui/input';
import { formatCurrency } from '../../../lib/utils';
import type { PriceListItem } from '../../../lib/priceListPromotion';
import { normalizeProductSearch } from '../../../lib/priceListPromotion';

export interface CampaignCatalogProduct {
  id: string;
  name: string;
  price: number;
  costPrice?: number;
  imageUrl?: string;
  sku?: string;
  gtin?: string;
  barcode?: string;
  internalCode?: string;
  description?: string;
  active?: boolean;
  stock?: number;
  hasVariations?: boolean;
  variants?: any[];
}

interface Candidate {
  key: string;
  productId: string;
  variantId?: string;
  name: string;
  originalPrice: number;
  costPrice: number | null;
  stock: number;
  active: boolean;
  imageUrl: string;
  identifiers: string[];
  searchText: string;
}

function candidateKey(productId: string, variantId?: string) {
  return `${productId}::${variantId || ''}`;
}

function resolveCostPrice(variantCost: unknown, productCost: unknown): number | null {
  const parsedVariant = variantCost !== undefined && variantCost !== null && variantCost !== '' ? Number(variantCost) : NaN;
  if (Number.isFinite(parsedVariant) && parsedVariant > 0) return parsedVariant;
  const parsedProduct = productCost !== undefined && productCost !== null && productCost !== '' ? Number(productCost) : NaN;
  if (Number.isFinite(parsedProduct) && parsedProduct > 0) return parsedProduct;
  return null;
}

export function PriceListEditor({ products, items, onChange }: {
  products: CampaignCatalogProduct[];
  items: PriceListItem[];
  onChange: (items: PriceListItem[]) => void;
}) {
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const candidates = useMemo<Candidate[]>(() => products.flatMap(product => {
    const variants = Array.isArray(product.variants) ? product.variants : [];
    const hasVariants = !!product.hasVariations && variants.length > 0;
    const productIds = [product.sku, product.gtin, product.barcode, product.internalCode].filter(Boolean).map(String);
    const makeCandidate = (variant?: any): Candidate => {
      const variantId = variant?.id ? String(variant.id) : undefined;
      const codes = [...productIds, ...(variant ? [variant.sku, variant.gtin, variant.barcode, variant.ean, variant.codigoBarras, variant.variantSku, variant.variantBarcode] : [])]
        .filter(Boolean).map((val) => normalizeProductSearch(val));
      const name = variant ? `${product.name} — ${variant.name || variant.variantName || variantId}` : product.name;
      return {
        key: candidateKey(product.id, variantId),
        productId: product.id,
        variantId,
        name,
        originalPrice: Number(variant?.price ?? variant?.variantPrice ?? product.price) || 0,
        costPrice: resolveCostPrice(variant?.costPrice ?? variant?.variantCostPrice, product.costPrice),
        stock: Number(variant?.stock ?? variant?.variantStock ?? product.stock) || 0,
        active: product.active !== false && variant?.active !== false,
        imageUrl: String(variant?.imageUrl || product.imageUrl || ''),
        identifiers: codes,
        searchText: normalizeProductSearch([name, product.description, ...codes].join(' '))
      };
    };
    // Products with variations are selected by individual variation/SKU.
    return hasVariants ? variants.map(makeCandidate) : [makeCandidate()];
  }), [products]);
  const byKey = useMemo(() => new Map(candidates.map(item => [item.key, item])), [candidates]);
  const selectedKeys = useMemo(() => new Set(items.map(item => candidateKey(item.productId, item.variantId))), [items]);

  const normalized = normalizeProductSearch(search);
  const results = useMemo(() => {
    if (!normalized) return [];
    const matches = candidates.filter(candidate => candidate.identifiers.includes(normalized) || candidate.searchText.includes(normalized));
    matches.sort((a, b) => Number(b.identifiers.includes(normalized)) - Number(a.identifiers.includes(normalized)) || a.name.localeCompare(b.name, 'pt-BR'));
    return matches.slice(0, 25);
  }, [candidates, normalized]);

  const add = (candidate: Candidate) => {
    if (!selectedKeys.has(candidate.key)) {
      onChange([...items, {
        productId: candidate.productId,
        ...(candidate.variantId ? { variantId: candidate.variantId } : {}),
        salePrice: 0
      }]);
    }
    setSearch('');
    searchRef.current?.focus();
  };

  const handleScanner = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const exact = results.filter(candidate => candidate.identifiers.includes(normalized));
    // Scanners typically send Enter. Never choose a potentially wrong duplicate code.
    if (exact.length === 1) add(exact[0]);
    else if (results.length === 1) add(results[0]);
  };

  return (
    <div className="p-4 sm:p-6 bg-black/40 rounded-3xl border border-red-500/20 space-y-4">
      <div>
        <h4 className="text-sm font-black text-red-500 uppercase">Lista de preços da campanha</h4>
        <p className="text-[11px] text-zinc-400 mt-1">Bipe o código de barras (Enter) ou pesquise por SKU, GTIN ou descrição. Adicione um produto e informe o <strong>preço final de venda</strong> em reais, não o valor do desconto.</p>
      </div>
      <div className="relative">
        <Barcode className="absolute left-3 top-1/2 -translate-y-1/2 text-red-500" size={18} />
        <Input
          ref={searchRef}
          value={search}
          onChange={event => setSearch(event.target.value)}
          onKeyDown={handleScanner}
          placeholder="Bipe o código, SKU, GTIN ou digite o nome..."
          className="pl-11 h-12 bg-zinc-900 border-zinc-700 rounded-xl text-sm"
          autoComplete="off"
        />
      </div>
      {normalized && (
        <div className="max-h-60 overflow-y-auto rounded-xl border border-white/10 divide-y divide-white/5 bg-zinc-900">
          {results.length ? results.map(candidate => (
            <button
              key={candidate.key}
              type="button"
              onClick={() => add(candidate)}
              className="flex w-full items-center gap-3 text-left p-3 hover:bg-zinc-800 disabled:opacity-60"
            >
              <div className="w-10 h-10 bg-zinc-800 rounded-lg overflow-hidden shrink-0">
                {candidate.imageUrl && <img src={candidate.imageUrl} alt="" className="w-full h-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-white text-xs truncate">{candidate.name}</p>
                <p className="text-[10px] text-zinc-400">
                  {candidate.identifiers.slice(0, 2).join(' • ')}{candidate.identifiers.length > 0 ? ' · ' : ''}Preço normal: {formatCurrency(candidate.originalPrice)} · Preço de custo: {candidate.costPrice !== null ? formatCurrency(candidate.costPrice) : 'Custo não informado'} · Saldo {candidate.stock}
                </p>
              </div>
              <span className="text-[10px] font-black text-red-500 shrink-0">{selectedKeys.has(candidate.key) ? 'INCLUÍDO' : <Plus size={18} />}</span>
            </button>
          )) : <p className="p-4 text-xs text-zinc-400">Nenhum item encontrado. Confira o código ou a descrição.</p>}
        </div>
      )}
      <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
        <h5 className="font-black uppercase text-xs text-white">Produtos da campanha</h5>
        <span className="text-xs font-black text-red-500">{items.length} {items.length === 1 ? 'item' : 'itens'}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-zinc-400 p-4 border border-dashed border-white/10 rounded-xl text-center">Adicione os produtos que receberão preços especiais.</p>
      ) : (
        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
          {items.map((item, index) => {
            const candidate = byKey.get(candidateKey(item.productId, item.variantId));
            const invalid = !Number.isFinite(Number(item.salePrice)) || Number(item.salePrice) <= 0 || (candidate && Number(item.salePrice) >= candidate.originalPrice);
            return (
              <div key={candidateKey(item.productId, item.variantId)} className="bg-zinc-900/80 border border-white/10 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {candidate?.imageUrl && <img src={candidate.imageUrl} alt="" className="h-10 w-10 rounded-md object-cover shrink-0" />}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-xs text-white font-bold truncate">{candidate?.name || `Produto ${item.productId}${item.variantId ? ` / ${item.variantId}` : ''}`}</p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-400">
                      <span>Preço normal: <strong className="text-zinc-200 font-semibold">{candidate ? formatCurrency(candidate.originalPrice) : '—'}</strong></span>
                      <span>
                        Preço de custo:{' '}
                        {candidate ? (
                          candidate.costPrice !== null ? (
                            <strong className="text-emerald-400 font-semibold">{formatCurrency(candidate.costPrice)}</strong>
                          ) : (
                            <span className="text-zinc-500 italic">Custo não informado</span>
                          )
                        ) : (
                          <span>—</span>
                        )}
                      </span>
                      <span className="text-[10px] text-zinc-500">{candidate ? `Saldo ${candidate.stock}` : 'Não localizado'}</span>
                    </div>
                    {candidate && (!candidate.active || candidate.stock <= 0) && <p className="text-[10px] text-amber-400 flex gap-1 items-center"><AlertTriangle size={11} /> Item indisponível no momento</p>}
                  </div>
                </div>
                <div className="flex items-end gap-2 sm:shrink-0">
                  <label className="block flex-1 sm:w-36">
                    <span className="block text-[10px] text-zinc-400 mb-1">Preço promocional (R$)</span>
                    <Input
                      type="number" min="0.01" step="0.01" inputMode="decimal"
                      value={item.salePrice === 0 ? '' : item.salePrice}
                      onChange={event => {
                        const next = [...items];
                        next[index] = { ...next[index], salePrice: event.target.value === '' ? 0 : Number(event.target.value) };
                        onChange(next);
                      }}
                      placeholder="Ex.: 29,90"
                      className={`h-10 bg-black/30 text-white ${invalid ? 'border-red-500/50' : 'border-white/10'}`}
                    />
                  </label>
                  <button type="button" title="Remover item" onClick={() => onChange(items.filter((_, idx) => idx !== index))} className="p-2.5 bg-red-500/10 text-red-500 rounded-xl hover:bg-red-500/20"><Trash2 size={17} /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="text-[10px] text-zinc-500">Os preços valem exclusivamente no período configurado. O preço normal do cadastro não será alterado. Itens sem estoque ou inativos não são ofertados ao cliente.</p>
    </div>
  );
}
