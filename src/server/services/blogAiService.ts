/** Rascunhos de artigos por modelos locais; não é um serviço de geração por IA. */
import type { BlogContentBlock, FAQItem } from '../../services/blogService';
const safe = (s: unknown) => String(s ?? '').trim();
const normalize = (s: unknown) => safe(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const excerpt = (s: string,n=160)=>safe(s).slice(0,n);

export interface BlogGenerationParams {
  tema: string;
  palavraChavePrincipal: string;
  palavrasChaveSecundarias: string[];
  objetivo: string;
  publico: string;
  tomVoz: string;
  palavras: number;
  categoria: string;
  tags: string[];
  produtosSelecionados: string[]; // custom ids provided manually
  sugerirProdutos: boolean;
  faqRequested: boolean;
  ctaRequested: boolean;
  seoLocal: boolean;
  catalogProductsList?: { id: string; name: string; price: number }[]; // list of active products to match
}

export interface BlogGenerationResult {
  titulo: string;
  slug: string;
  subtitulo: string;
  resumo: string;
  metaTitle: string;
  metaDescription: string;
  tags: string[];
  palavrasChave: string[];
  categoriaSugerida: string;
  content: string; // Markdown text
  contentBlocks: BlogContentBlock[];
  faqs: FAQItem[];
  coverImage?: string;
  coverImageAlt?: string;
  relatedProducts: string[]; // names of related products
  suggestedProductIds?: string[]; // IDs of products from catalog to inject
  internalLinks: { text: string; url: string }[];
  relatedArticles: string[];
  tokensEstimated?: number;
}

export const blogAiService = {
  async generateBlogPost(params: BlogGenerationParams): Promise<BlogGenerationResult> {
    const tema = safe(params.tema), palavra = safe(params.palavraChavePrincipal || tema);
    const publico = safe(params.publico) || 'clientes da Discreta Boutique';
    const headline = tema;
    const base = `Neste guia sobre ${tema}, reunimos pontos para consulta e edição pela equipe da Discreta Boutique. Verifique as informações dos produtos e atualize antes de publicar.`;
    const chosenIds = (params.produtosSelecionados || []).filter(Boolean);
    const related = (params.catalogProductsList || []).filter(p=>chosenIds.includes(p.id));
    const blocks: BlogContentBlock[] = [
      {id:'intro',type:'paragraph',content:base},
      {id:'h1',type:'heading',level:2,content:`O que observar sobre ${tema}`},
      {id:'p2',type:'paragraph',content:`Para ${publico}, considere características, opções disponíveis e preferências pessoais. Consulte as informações cadastradas no catálogo.`},
      {id:'h2',type:'heading',level:2,content:'Como escolher com atenção'},
      {id:'bullet',type:'bullet_list',items:['Verifique a descrição e as características cadastradas','Consulte as opções e a disponibilidade','Entre em contato se precisar de orientação']},
    ];
    if (chosenIds.length) blocks.push({id:'produtos',type:'product_grid',productIds:chosenIds});
    const faqs = params.faqRequested ? [{question:`Onde consultar ${tema}?`,answer:'Consulte os produtos disponíveis no catálogo da Discreta Boutique.'}] : [];
    if (params.ctaRequested) blocks.push({id:'cta',type:'cta',content:'Confira o catálogo e fale com nossa equipe.',url:'https://discretaboutique.com.br/catalogo',style:'primary'});
    blocks.push({id:'conclusao',type:'conclusion',content:'Os detalhes e a disponibilidade devem ser confirmados no catálogo antes da compra.'});
    return {
      titulo:headline, slug:normalize(tema), subtitulo:`Informações e sugestões sobre ${tema}`,
      resumo:excerpt(base), metaTitle:excerpt(`${headline} | Discreta Boutique`,60),
      metaDescription:excerpt(base,155), tags:params.tags||[],
      palavrasChave:[palavra,...(params.palavrasChaveSecundarias||[])],categoriaSugerida:params.categoria||'Geral',
      content:`# ${headline}\n\n${base}\n\n## O que observar\n\nVerifique o catálogo e confira as opções disponíveis.`,
      contentBlocks:blocks,faqs,relatedProducts:related.map(p=>p.name),suggestedProductIds:chosenIds,
      internalLinks:[{text:'Catálogo Discreta Boutique',url:'/catalogo'}],relatedArticles:[],
    };
  },
  async generateSEOClusterSuggestions(params: {tema:string;catalogProductsList?:{id:string;name:string;price:number}[]}) {
    const tema=safe(params.tema), s=normalize(tema);
    const topics=['Como escolher','Principais características de','Cuidados e orientações sobre'];
    return {
      title:`Guia de ${tema}`,slug:`guia-${s}`,description:`Conteúdos sobre ${tema} para consulta no catálogo.`,
      mainKeyword:tema,secondaryKeywords:[`guia ${tema}`,`${tema} Discreta Boutique`],
      pillarSuggestion:{title:`Guia de ${tema}`,slug:`guia-${s}-completo`,summary:`Organize informações sobre ${tema} a partir do catálogo.`},
      clusterSuggestions:topics.map((t,i)=>({title:`${t} ${tema}`,summary:`Roteiro editorial a revisar com os dados reais.`,slug:`${normalize(t)}-${s}`})),
      suggestedProducts:[]
    };
  }
};
