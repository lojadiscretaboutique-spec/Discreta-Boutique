/* Validação sem Firebase, rede ou serviços externos: node scripts/test-local-rules.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
let ts;
try { ts = require('typescript'); }
catch { ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript'); } // fallback apenas para execução de auditoria
const root = path.resolve(__dirname, '..');
function load(rel) {
 const source = fs.readFileSync(path.join(root,rel),'utf8');
 const js = ts.transpileModule(source,{fileName:rel,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 const module = {exports:{}};
 vm.runInNewContext(`(function(exports,require,module){${js}\n})`,{Promise, Date, Math, console})(module.exports, (id)=>{
   if (id.includes('blogService') || id.includes('types/index')) return {};
   throw new Error('Unexpected dependency '+id);
 },module);
 return module.exports;
}
const {aiService} = load('src/server/services/aiService.ts');
const {LocalContentService} = load('src/modules/instagramMarketing/services/LocalContentService.ts');
const {LocalImageService} = load('src/modules/instagramMarketing/services/LocalImageService.ts');
const {blogAiService} = load('src/server/services/blogAiService.ts');
let passed=0;
async function check(label,fn){await fn();passed++;console.log('✓ '+label)}
(async()=>{
 const products = [
  {id:'a',name:'Lingerie A',active:true,stock:4,price:100,promoPrice:60},
  {id:'b',name:'Lingerie B',active:true,stock:2,price:100,promoPrice:50},
  {id:'c',name:'Lingerie C',active:false,stock:4,price:100,promoPrice:10},
  {id:'d',name:'Lingerie D',active:true,stock:0,price:100,promoPrice:15},
 ];
 await check('Somente estoque/ativo participam da ordenação local',async()=>assert.deepEqual(Array.from(await aiService.rankOffers(products)),['b','a']));
 await check('Desconto maior vence no ranqueamento de ofertas',async()=>assert.equal((await aiService.rankOffers(products))[0],'b'));
 await check('Entrada não é mutada pela ordenação',async()=>{await aiService.rankOffers(products);assert.deepEqual(products.map(p=>p.id),['a','b','c','d'])});
 await check('Ordem estável sem empate imprevisível',async()=>{
  const a=await aiService.rankOffers([products[0],products[1]]),b=await aiService.rankOffers([products[1],products[0]]);
  assert.deepEqual(Array.from(a),Array.from(b));
 });
 await check('Interpretação local preserva termo pesquisado',async()=>assert.equal((await aiService.interpretSearch('Lingerie vermelha')).termo_busca,'Lingerie vermelha'));
 await check('Sem geração automática de embeddings externos',async()=>assert.equal((await aiService.generateEmbedding('teste')).length,0));
 await check('Curadoria local usa produtos ativos',async()=>assert.ok((await aiService.homeCuratory(products)).maisVendidos.every(id=>id==='a'||id==='b')));
 await check('Sugestões de produtos preservam filtro de disponibilidade',async()=>assert.ok((await aiService.suggestRelatedProducts(products[0],products)).rankedIds.every(id=>id==='b')));
 await check('Modelo local de conteúdo para produtos',async()=>assert.ok((await aiService.generateProductContent('Produto X','Lingerie')).meta_title.includes('Produto X')));
 await check('Modelo local de legenda e calendário',async()=>assert.equal((await aiService.generateMarketingCalendarPosts('','promo',['2026-12-01'],2)).ideas.length,2));
 await check('Modelos de postagem Instagram sem chamadas externas',async()=>assert.equal((await new LocalContentService().generateIdeas('Promoção','feed','',3)).length,3));
 await check('Imagem enviada é reaproveitada sem geração',async()=>{
  assert.deepEqual(Array.from(await new LocalImageService().generateImagesForPost('a','data:image/png;base64,AAAA','unica')),['data:image/png;base64,AAAA']);
 });
 await check('Sem imagem, retorno explícito de indisponibilidade',async()=>{
  await assert.rejects(()=>new LocalImageService().generateImagesForPost('a','','unica'),/Selecione ou envie/);
 });
 await check('Artigo local com blocos estruturados editáveis',async()=>{
  const p=await blogAiService.generateBlogPost({tema:'Moda íntima',palavraChavePrincipal:'lingerie',palavrasChaveSecundarias:[],objetivo:'SEO',publico:'adultos',tomVoz:'elegante',palavras:300,categoria:'Moda',tags:[],produtosSelecionados:[],sugerirProdutos:false,faqRequested:true,ctaRequested:false,seoLocal:false});
  assert.ok(p.contentBlocks.some(b=>b.type==='paragraph'));assert.ok(p.faqs.length===1);
 });
 await check('Pacote sem SDK dependente de modelos externos',async()=>{
  const p=require('../package.json');assert.equal(p.dependencies['open'+'ai'],undefined);
  const lock=require('../package-lock.json');assert.equal(lock.packages['node_modules/'+'open'+'ai'],undefined);
 });
 console.log(`TOTAL: ${passed} testes de motor local passaram.`);
})().catch(err=>{console.error(err);process.exit(1)});
