/* Fast, deterministic rules checks. Run: npm run test:campaign */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTypescriptModule(relativePath, dependencyOverrides = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', relativePath), 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText;
  const module = { exports: {} };
  const localRequire = id => {
    if (id in dependencyOverrides) return dependencyOverrides[id];
    return require(id);
  };
  new Function('module', 'exports', 'require', js)(module, module.exports, localRequire);
  return module.exports;
}

const rules = loadTypescriptModule('src/lib/priceListPromotion.ts');
const home = loadTypescriptModule('src/lib/homePromotionRules.ts', { './priceListPromotion': rules });
let tests = 0;
const check = (desc, fn) => { fn(); tests++; console.log('✓', desc); };
const productId = 'sku-123';
const regular = { id: '1', active: true, type: 'price_list', priority: 30, startDate: '2026-11-25', endDate: '2026-11-30', priceItems: [{ productId, salePrice: 29.9 }] };

check('Datas consideram o fuso da loja em Fortaleza', () => {
  assert.equal(rules.localShopDate(new Date('2026-11-25T02:00:00Z')), '2026-11-24');
  assert.equal(rules.localShopDate(new Date('2026-11-25T03:00:00Z')), '2026-11-25');
});
check('Campanha inclusiva nas datas inicial e final', () => {
  assert.equal(rules.isCampaignActive(regular, new Date('2026-11-25T12:00:00Z')), true);
  assert.equal(rules.isCampaignActive(regular, new Date('2026-11-30T12:00:00Z')), true);
});
check('Fora do período não ativa a campanha', () => {
  assert.equal(rules.isCampaignActive(regular, new Date('2026-11-24T12:00:00Z')), false);
  assert.equal(rules.isCampaignActive(regular, new Date('2026-12-01T12:00:00Z')), false);
});
check('Produto específico recebe preço final, não desconto', () => {
  const result = rules.resolvePriceListCampaign([{...regular,startDate:'',endDate:''}], productId, 79.9);
  assert.equal(result.price, 29.9);
});
check('Preço igual ou acima do original é rejeitado', () => {
  assert.equal(rules.resolvePriceListCampaign([{...regular,startDate:'',endDate:''}], productId, 29.9), null);
});
check('Variação específica não interfere em outras variações', () => {
  const campaign = {...regular,startDate:'',endDate:'',priceItems:[{productId,variantId:'azul',salePrice:19.9}]};
  assert.equal(rules.resolvePriceListCampaign([campaign],productId,49.9,'azul').price,19.9);
  assert.equal(rules.resolvePriceListCampaign([campaign],productId,49.9,'rosa'),null);
});
check('Promoção geral não apaga preço específico da variação', () => {
  const campaign = {...regular,startDate:'',endDate:'',priceItems:[{productId,salePrice:29.9},{productId,variantId:'azul',salePrice:18.9}]};
  assert.equal(rules.resolvePriceListCampaign([campaign],productId,79.9,'azul').price,18.9);
  assert.equal(rules.resolvePriceListCampaign([campaign],productId,79.9,'rosa').price,29.9);
});
check('Campanha com prioridade maior vence conflito', () => {
  const lower = {...regular,id:'2',startDate:'',endDate:'',priority:5,priceItems:[{productId,salePrice:9.9}]};
  const higher = {...regular,startDate:'',endDate:'',priority:10};
  assert.equal(rules.resolvePriceListCampaign([lower,higher],productId,79.9).price,29.9);
});
check('Mesma prioridade desempata pelo menor preço', () => {
  const campaign2 = {...regular,id:'2',startDate:'',endDate:'',priceItems:[{productId,salePrice:19.9}]};
  assert.equal(rules.resolvePriceListCampaign([regular,campaign2],productId,79.9).price,19.9);
});
check('Campanha inativa não altera preços', () => {
  assert.equal(rules.resolvePriceListCampaign([{...regular,active:false}], productId,79.9),null);
});
check('Busca remove acentos e distingue códigos', () => {
  assert.equal(rules.normalizeProductSearch('  Camisóla ROSA  '), 'camisola rosa');
  assert.equal(rules.normalizeProductSearch(' 7890001 '), '7890001');
});
check('Home só exibe elegíveis ativos com imagem e saldo', () => {
  const campaign = {...regular,startDate:'',endDate:''};
  const p={id:productId,active:true,stock:5,price:79.9,images:[{url:'https://example.org/a.webp'}]};
  assert.equal(home.isEligibleAnyHomePromotion(p,[campaign]),true);
  assert.equal(home.isEligibleAnyHomePromotion({...p,active:false},[campaign]),false);
  assert.equal(home.isEligibleAnyHomePromotion({...p,stock:0},[campaign]),false);
  assert.equal(home.isEligibleAnyHomePromotion({...p,images:[]},[campaign]),false);
});
check('Preço de variação ativa qualifica produto na Home', () => {
  const campaign = {...regular,startDate:'',endDate:'',priceItems:[{productId, variantId:'azul',salePrice:49.9}]};
  assert.equal(rules.hasActivePriceListCampaign([campaign],productId,29.9),true);
});
console.log(`\n${tests} verificações da campanha passaram.`);
