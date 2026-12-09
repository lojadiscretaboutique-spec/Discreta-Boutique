/**
 * Motor local de regras e modelos de texto da Discreta Boutique.
 * Mantém os contratos da API legada para não quebrar formulários existentes.
 * Não importa SDKs de modelos, não usa secrets e não faz chamadas externas.
 */

const clean = (v: unknown) => String(v ?? '').trim();
const norm = (v: unknown) => clean(v).toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const tokens = (v: unknown) => norm(v).split(/[^a-z0-9]+/).filter(s => s.length > 2);
const unique = (v: string[]) => [...new Set(v.map(s => clean(s)).filter(Boolean))];
const slug = (v: unknown) => norm(v).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const number = (v: any) => Number.isFinite(Number(v)) ? Number(v) : 0;
const active = (p: any) => p && p.active !== false && p.extras?.showInCatalog !== false &&
  (p.isCombo || p.allowBackorder || p.controlStock === false || number(p.stock) > 0 ||
    (Array.isArray(p.variants) && p.variants.some((v: any) => number(v.stock) > 0)));
const price = (p: any) => number(p.promoPrice) > 0 && number(p.promoPrice) < number(p.price) ? number(p.promoPrice) : number(p.price);
const score = (p: any) => number(p.homeScore) * 3 + number(p.homeClicks) * 4 + number(p.cliques) +
  number(p.conversoes) * 10 + number(p.score) + (p.featured ? 20 : 0);
const stable = (a: any, b: any) => clean(a.name).localeCompare(clean(b.name), 'pt-BR') || clean(a.id).localeCompare(clean(b.id));
const discount = (p: any) => number(p.price) > 0 ? Math.max(0, (number(p.price) - price(p)) / number(p.price)) : 0;
const byOffers = (a: any, b: any) => discount(b) - discount(a) || score(b) - score(a) || stable(a,b);
const relatedScore = (a: any, b: any) => {
  const sameCategory = clean(a.categoryId) && clean(a.categoryId) === clean(b.categoryId) ? 50 : 0;
  const match = tokens(a.name).filter(t => tokens(b.name).includes(t)).length * 12;
  return sameCategory + match + score(b);
};
const meta = (text: string, length: number) => text.slice(0, length).trim();

export const aiService = {
  async generateProductContent(nome: string, categoria: string | string[], existingDescription?: string) {
    const cat = Array.isArray(categoria) ? categoria.join(', ') : clean(categoria);
    const base = clean(existingDescription) || `${nome}. Consulte as informações, opções e disponibilidade na Discreta Boutique.`;
    const tags = unique([...tokens(nome), ...tokens(cat)]);
    return {
      titulo: meta(clean(nome), 100), descricao_curta: meta(base, 230),
      descricao_longa: `<p>${base.replace(/[<>&]/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;'}[c] || c))}</p>`,
      meta_title: meta(`${nome} | Discreta Boutique`, 100),
      meta_description: meta(`${nome}. Veja detalhes e disponibilidade na Discreta Boutique. Atendimento discreto.`, 200),
      palavras_chave: tags, sinonimos: [], termos_busca: [nome, `${nome} ${cat}`].filter(Boolean)
    };
  },
  async generateCategoryContent(nome: string, _slug?: string, existingDesc?: string) {
    const summary = clean(existingDesc) || `Confira os produtos da categoria ${nome} na Discreta Boutique.`;
    return {
      descricao_curta: summary, descricao_completa: summary,
      meta_titulo: meta(`${nome} | Discreta Boutique`,100),
      meta_descricao: meta(`Explore ${nome} na Discreta Boutique. Veja os produtos disponíveis.`,200),
      palavras_chave: unique(tokens(nome))
    };
  },
  async enrichProduct(title: string, description: string) {
    const keywords = unique([...tokens(title), ...tokens(description)]).slice(0,30);
    return {keywords, synonyms: [], searchTerms: [clean(title), ...keywords].filter(Boolean)};
  },
  async interpretSearch(query: string) {
    const term = clean(query);
    return {
      termo_busca: term, categoria: '', subcategorias_sugeridas: [], intencao: 'buscar_produto',
      caracteristicas: [], nivel_usuario: '', sinonimos: [], termos_relacionados: tokens(term),
      produtos_recomendados: [], sugestao_curadoria: '', mensagem_personalizada: ''
    };
  },
  async generateEmbedding(_text: string) { return [] as number[]; },
  async huntProducts(searchQuery: string, products: any[]) {
    const tt = tokens(searchQuery);
    const matches = (products || []).filter(active).map(p => ({p, sc: tt.reduce((n, t) => n + (norm(p.name).includes(t) ? 20 : 0) + (norm(p.description).includes(t) ? 4 : 0),0)}))
      .filter(x=>x.sc > 0).sort((a,b)=>b.sc-a.sc || stable(a.p,b.p));
    return {rankedIds: matches.map(x=>x.p.id), mensagem: ''};
  },
  async suggestRelatedProducts(targetProduct: any, products: any[]) {
    const rankedIds = (products || []).filter(p=>active(p) && p.id !== targetProduct.id)
      .sort((a,b)=>relatedScore(targetProduct,b)-relatedScore(targetProduct,a) || stable(a,b))
      .slice(0, 8).map(p=>p.id);
    return {rankedIds, mensagem: 'Veja também outros produtos disponíveis no nosso catálogo.'};
  },
  async suggestComplements(productNames: string[]) {
    const text = norm((productNames || []).join(' '));
    const foco = text.includes('lingerie') || text.includes('calcinha') ? 'cosmetico' : text.includes('lubrificante') ? 'lingerie' : 'acessorio';
    return { foco_complemento: foco, caracteristicas: [], motivo: 'Produtos complementares disponíveis no catálogo.' };
  },
  async botConsult(pergunta: string, _context?: any) {
    return `Para consultar disponibilidade, valores e detalhes de produtos, acesse o catálogo ou fale com nossa equipe. Sua consulta: ${clean(pergunta).slice(0,150)}`;
  },
  async rankOffers(products: any[], _force = false): Promise<string[]> {
    return (products || []).filter(active).sort(byOffers).map(p=>p.id).filter(Boolean);
  },
  async homeCuratory(products: any[]) {
    const items = (products || []).filter(active);
    const ranked = [...items].sort((a,b)=>score(b)-score(a) || stable(a,b));
    const recent = [...items].sort((a,b)=>number(b.createdAt?.seconds)-number(a.createdAt?.seconds) || stable(a,b));
    return { destaques:ranked.filter(p=>p.featured).slice(0,12).map(p=>p.id),
      lancamentos:recent.slice(0,12).map(p=>p.id), maisVendidos:ranked.slice(0,12).map(p=>p.id),
      emAlta:ranked.slice(0,12).map(p=>p.id), fraseImpacto:'Novidades e ofertas da Discreta Boutique' };
  },
  async analyzeCatalog(products: any[], categories: any[]) {
    const all = Array.isArray(products) ? products : [];
    const available = all.filter(active);
    return {totalProdutos: all.length, produtosDisponiveis: available.length,
      categorias: Array.isArray(categories) ? categories.length : 0,
      itensSemEstoque: all.filter(p=>number(p.stock)<=0).length,
      observacao: 'Indicadores calculados localmente sobre os dados fornecidos.'};
  },
  async generateStrategicReport(data: any) {
    const stat = data?.stats || {};
    return {
      diagnostico_executivo:`Resumo dos indicadores: ${number(stat.activeProducts)} produtos ativos e ${number(stat.totalOrders)} pedidos informados.`,
      principais_descobertas:['Os números são calculados a partir dos dados disponibilizados pela loja.'],
      oportunidades:[], problemas_criticos:[],
      comportamento_cliente:{padrao_identificado:'Não avaliado automaticamente.',perfis_dominantes:[]},
      acoes_recomendadas:[], previsoes:[],
      comparacao_estrategica:'Compare as vendas online e físicas nos relatórios financeiros.',
      resumo_final:'Painel local de indicadores. Interpretações gerenciais exigem revisão humana.'
    };
  },
  async generateMarketingCalendarPosts(_brandRules: string, objectives: string, days: string[], postsPerDay: number) {
    const ideas = (days || []).flatMap(date => Array.from({length: Math.min(5, Math.max(1, number(postsPerDay)))}, (_,idx)=>({
      date, titulo: `${clean(objectives) || 'Novidades da Discreta Boutique'}${idx ? ` — ${idx+1}` : ''}`,
      descricao: `✨ ${clean(objectives) || 'Confira nossa seleção especial.'}\n\nVeja as opções e os valores atualizados no catálogo da Discreta Boutique. 🖤\n\nAcesse o link do perfil para saber mais.`,
      hashtags:'#discretaboutique #novidades #icoce'
    })));
    return {ideas};
  },
  async generateMarketingCopywriting(topic: string, tone: string, ctaGoal: string, format: string) {
    const t = clean(topic), cta = clean(ctaGoal) || 'Acesse nosso catálogo';
    return {options:[
      {label:'Modelo de divulgação', headline:`✨ ${t}`,copy:`${t}\n\nConfira as novidades da Discreta Boutique no nosso catálogo.`,cta,hashtags:['discretaboutique']},
      {label:'Modelo informativo', headline:`Saiba mais: ${t}`,copy:`${t}\n\nInformações, preços e disponibilidade pelo nosso atendimento.`,cta,hashtags:['discretaboutique','catalogo']},
      {label:'Modelo direto', headline:t,copy:`🖤 ${t}\n\nConsulte as opções disponíveis na nossa loja.`,cta,hashtags:['discretaboutique']}
    ]};
  },
  async generateMarketingImage(_imagePrompt: string, referenceUrl?: string) {
    if (referenceUrl && /^https?:\/\//i.test(referenceUrl)) return {imageUrl: referenceUrl, reusedReference:true};
    throw new Error('Geração automática de imagens desativada. Envie ou selecione uma imagem existente na biblioteca.');
  },
  async marketingRewrite(originalCopy: string, instruction: string) {
    const text = clean(originalCopy);
    const task = norm(instruction);
    let copy = text;
    if (/encurt|resum|mais curt|reduz/.test(task)) {
      const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
      copy = sentences.slice(0,2).join(' ').slice(0,220).trim();
      if (copy.length === 220 && text.length > 220) copy = copy.replace(/\s+\S*$/, '') + '…';
    } else if (/formal|sem emoji/.test(task)) {
      copy = text.replace(/[\u{1F300}-\u{1FAFF}]/gu, '').replace(/\s+/g,' ').trim();
    } else if (/chamada|cta|convite/.test(task) && !text.includes('Confira nosso catálogo')) {
      copy = `${text}\n\nConfira nosso catálogo para ver os produtos disponíveis.`;
    }
    return {copy};
  },
  async recruitmentChat(_messages: any[], _systemPrompt: string) { return 'Preencha os campos solicitados para continuar a inscrição.'; },
  async recruitmentExtract(_messages: any[]) { return {}; },
  async analyzeCandidate(candidateData: any, _customPrompt?: string) {
    const fields = candidateData?.dadosEstruturados || candidateData?.structuredData || {};
    const filled = Object.values(fields).filter(v=>clean(v)).length;
    return {
      nivelAderencia:'nao_avaliado', resumoProfissional:`Ficha com ${filled} informações registradas. A avaliação do perfil deve ser feita pelo responsável pelo recrutamento.`,
      pontosFortes:[], pontosAtencao:[], riscos:[], oportunidades:[],
      perguntasSugeridas:[], perguntasRecomendadas:[], camposIncompletos:[],
      justificativaObjetiva:'Não há classificação automática de aderência.',
      parecerFinal:'Nenhum parecer automatizado foi atribuído. Análise humana necessária.',
      observacaoFinal:'Resumo descritivo dos dados; sem pontuação automatizada.',
      observacoes:'Resumo descritivo dos dados; sem pontuação automatizada.'
    };
  }
};
