import { Request, Response } from 'express';
import { aiService } from '../services/aiService.js';
import { productService } from '../../services/productService.js';
import { candidateService } from '../../services/candidateService.js';
import { z } from 'zod';
import { db } from '../../lib/firebase.js';
import { collection, addDoc, serverTimestamp, query, where, getDocs, limit, updateDoc, increment, orderBy } from 'firebase/firestore';

const GenerateProductInput = z.object({
  nome: z.string().min(3).max(100),
  categoria: z.union([z.string().min(3).max(100), z.array(z.string())]),
  descricao: z.string().optional()
});

const GenerateCategoryInput = z.object({
  nome: z.string().min(3).max(100),
  slug: z.string().optional(),
  existingDesc: z.string().optional()
});

export const generateProduct = async (req: Request, res: Response) => {
  try {
    const { nome, categoria, descricao } = GenerateProductInput.parse(req.body);
    const result = await aiService.generateProductContent(nome, categoria, descricao);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const generateCategory = async (req: Request, res: Response) => {
  try {
    const { nome, slug, existingDesc } = GenerateCategoryInput.parse(req.body);
    const result = await aiService.generateCategoryContent(nome, slug, existingDesc);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

const InterpretSearchInput = z.object({
  busca: z.string().min(2).max(500)
});

const TrackClickInput = z.object({
  searchId: z.string(),
  productId: z.string()
});

/**
 * Normalização robusta de busca
 */
const normalizeQuery = (text: string) => {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove acentos
    .replace(/[?!.;,]/g, '')
    .replace(/qual o melhor|quero algo para|você tem|onde encontro|preciso de/g, '')
    .trim();
};

// Interpretação determinística: não reaproveitar respostas de modelos gravadas
// no antigo cache e não consultar Firestore para cada consulta textual.
export const interpretSearch = async (req: Request, res: Response) => {
  try {
    const { busca } = InterpretSearchInput.parse(req.body);
    const normalizedBusca = normalizeQuery(busca);
    const searchId = 'busca_local_' + normalizedBusca.replace(/[^a-z0-9]+/g,'_').slice(0,60);
    res.json({searchId, interpretacao: await aiService.interpretSearch(busca)});
  } catch (error: any) {
    res.status(400).json({ error: 'Informe um termo válido para buscar produtos.' });
  }
};

export const trackClick = async (req: Request, res: Response) => {
  try {
    const { searchId, productId } = TrackClickInput.parse(req.body);
    
    // Buscar o documento da busca pelo ID customizado
    const qSearch = query(collection(db, 'intelligent_searches'), where('id', '==', searchId), limit(1));
    const snap = await getDocs(qSearch);
    if (!snap.empty) {
      await updateDoc(snap.docs[0].ref, { cliques: increment(1) });
    }

    // Atualizar o produto
    await productService.trackInteraction(productId, 'click', searchId);
    
    res.json({ success: true });
  } catch (error) {
    console.error('[TRACK_CLICK_ERROR]', error);
    res.status(400).json({ error: 'Erro ao registrar clique' });
  }
};

export const getSearchSuggestions = async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string || '').toLowerCase().trim();
    if (!q) return res.json({ suggestions: [], products: [] });

    const searchRef = collection(db, 'intelligent_searches');
    const productsRef = collection(db, 'products');
    const categoriesRef = collection(db, 'categories');
    
    // 1. Fetch from previous successful searches, products, and categories
    const qSearches = query(
      searchRef, 
      orderBy('cliques', 'desc'),
      limit(100) 
    );

    const qProducts = query(
      productsRef,
      where('active', '==', true),
      limit(200)
    );

    const [snapSearches, snapProducts, snapCategories] = await Promise.all([
      getDocs(qSearches),
      getDocs(qProducts),
      getDocs(categoriesRef)
    ]);

    const suggestionsSet = new Set<string>();
    const searchSuggestionsList: {term: string, cliques: number}[] = [];

    // Add previous searches that match the prefix
    snapSearches.docs.forEach(d => {
      const data = d.data();
      const term = (data.termo || '').toLowerCase();
      if (term.includes(q)) {
        searchSuggestionsList.push({ term, cliques: data.cliques || 0 });
      }
    });

    // Add categories that match the query
    snapCategories.docs.forEach(d => {
      const catData = d.data();
      const catName = (catData.name || '').toLowerCase();
      if (catName.includes(q)) {
        suggestionsSet.add(catName);
      }
    });

    // Sort by cliques and add to set
    searchSuggestionsList
      .sort((a, b) => b.cliques - a.cliques)
      .forEach(s => suggestionsSet.add(s.term));

    const matchingProducts: any[] = [];
    
    // Build a category map for product preview filtering
    const categoryMap = new Map();
    snapCategories.docs.forEach(d => categoryMap.set(d.id, { id: d.id, ...d.data() }));

    // Extract relevant words from products and identify matching products for the preview
    snapProducts.docs.forEach(d => {
      const pData = d.data();
      const name = (pData.name || '').toLowerCase();
      const pTags = (pData.seo?.keywords || []).map((t: any) => String(t).toLowerCase());
      const aiKeywords = (pData.ai_keywords || []).map((k: any) => String(k).toLowerCase());
      const aiSynonyms = (pData.ai_synonyms || []).map((s: any) => String(s).toLowerCase());
      const allTags = [...pTags, ...aiKeywords, ...aiSynonyms];
      
      // Also match based on category name
      const catObj = pData.categoryId ? categoryMap.get(pData.categoryId) : null;
      const catName = (catObj?.name || '').toLowerCase();
      
      const isMatch = name.includes(q) || allTags.some(t => t.includes(q)) || catName.includes(q);

      if (isMatch && matchingProducts.length < 4) {
        matchingProducts.push({
          id: d.id,
          name: pData.name,
          price: pData.price,
          promoPrice: pData.promoPrice,
          imageUrl: pData.images?.find((img: any) => img.isMain)?.url || pData.images?.[0]?.url || '',
          slug: pData.seo?.slug
        });
      }

      if (suggestionsSet.size < 12) {
        if (name.includes(q)) {
          const parts = name.split(/\s+/);
          parts.forEach((p: string) => {
            if (p.startsWith(q) && p.length > 2) suggestionsSet.add(p);
          });
          if (name.length < 30) suggestionsSet.add(name);
        }

        allTags.forEach((t: string) => {
          if (t.startsWith(q) || (q.length > 3 && t.includes(q))) {
            suggestionsSet.add(t);
          }
        });
      }
    });

    const finalSuggestions = Array.from(suggestionsSet).slice(0, 6);
    res.json({
      suggestions: finalSuggestions,
      products: matchingProducts
    });
  } catch (error) {
    console.error('[GET_SUGGEST_ERROR]', error);
    res.status(500).json({ error: 'Erro ao buscar sugestões' });
  }
};

export const botConsult = async (req: Request, res: Response) => {
  try {
    const { busca } = req.body;
    const result = await aiService.interpretSearch(busca);
    res.json({
      original: busca,
      intencao: result.intencao,
      categoria: result.categoria,
      link: `https://${req.get('host')}/catalogo?cat=${encodeURIComponent(result.categoria || 'all')}`,
      sugestao: result.mensagem_personalizada || '',
      texto_whatsapp: `🌸 *Discreta Boutique* 🌸\n\nEntendi sua busca: "${busca}"\n\n*Sugestão:* ${result.mensagem_personalizada}\n\nConfira nossa seleção completa aqui: https://${req.get('host')}/catalogo?cat=${encodeURIComponent(result.categoria || 'all')}`
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const enrichProduct = async (req: Request, res: Response) => {
  try {
    const { title, description } = req.body;
    const result = await aiService.enrichProduct(title, description);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const generateEmbedding = async (req: Request, res: Response) => {
  try {
    const { text } = req.body;
    const result = await aiService.generateEmbedding(text);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const suggestCartComplements = async (req: Request, res: Response) => {
  try {
    const { items } = req.body; // Array de { name: string, id: string }
    if (!items || !Array.isArray(items)) return res.status(400).json({ error: 'Itens do carrinho não informados' });

    const productNames = items.map(i => i.name);
    const suggestion = await aiService.suggestComplements(productNames);

    // Buscar no catálogo para encontrar o melhor "foco_complemento"
    const productsRef = collection(db, 'products');
    const productsSnap = await getDocs(query(productsRef, where('active', '==', true), limit(200)));
    const allProducts = productsSnap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];

    // Remover produtos que já estão no carrinho e aplicar filtros rigorosos (imagens, catálogo e estoque)
    const cartIds = items.map(i => i.id);
    let candidateProducts = allProducts.filter(p => {
      const isNotIdInCart = !cartIds.includes(p.id);
      const hasImage = p.images && p.images.length > 0;
      const showsInCatalog = p.extras?.showInCatalog !== false;
      const hasStock = p.allowBackorder || !p.controlStock || Number(p.stock) > 0 ||
        (Array.isArray(p.variants) && p.variants.some((v: any) => Number(v.stock) > 0));
      return isNotIdInCart && p.active === true && hasImage && showsInCatalog && hasStock;
    });

    // Sem fallback que mostre ao cliente itens sem imagem ou indisponíveis.
    const ranked = candidateProducts.map(p => {
      // Pontuação fixa: classificação estável para o mesmo catálogo.
      let score = 0; 
      const nameInfo = (p.name + " " + (p.description || "")).toLowerCase();
      const catInfo = (p.categoryId || p.category || "").toLowerCase();
      
      // Match principal (ex: "lubrificante")
      const foco = suggestion.foco_complemento.toLowerCase();
      if (nameInfo.includes(foco)) score += 50;
      if (catInfo.includes(foco)) score += 30; // Categoria bater com o foco é muito relevante

      // Match de características
      suggestion.caracteristicas.forEach(f => {
        const feature = f.toLowerCase();
        if (nameInfo.includes(feature)) score += 15;
      });

      // Bônus para produtos com maior taxa de conversão (se disponível)
      if (p.stats?.purchases) score += Math.min(p.stats.purchases * 2, 20);

      return { ...p, score };
    });

    // Empates são resolvidos pelo nome e ID para preservar a ordem entre acessos.
    ranked.sort((a, b) => b.score - a.score ||
      String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR') ||
      String(a.id || '').localeCompare(String(b.id || ''), 'pt-BR'));
    const selectedProducts = ranked.slice(0, 2);

    res.json({
      motivo: suggestion.motivo,
      produtos: selectedProducts.map(p => {
        const mainImage = p.images?.find((img: any) => img.isMain)?.url || p.images?.[0]?.url || p.imageUrl || p.image || '';
        return {
          id: p.id,
          name: p.name,
          shortDescription: p.shortDescription || p.subtitle || '',
          price: p.price,
          imageUrl: mainImage,
          category: p.categoryId || p.category || '',
          sku: p.sku || ''
        };
      })
    });
  } catch (error: any) {
    console.error('[CART_SUGGEST][ERROR]', error.message);
    res.status(500).json({ error: error.message });
  }
};

export const suggestRelatedProducts = async (req: Request, res: Response) => {
  try {
    const { productId } = req.body;
    if (!productId) return res.status(400).json({ error: 'ID do produto não informado' });

    // 1. Buscar o produto alvo e o catálogo
    const productsRef = collection(db, 'products');
    const [targetSnap, catalogSnap] = await Promise.all([
      getDocs(query(productsRef, where('__name__', '==', productId))),
      getDocs(query(productsRef, where('active', '==', true), limit(200)))
    ]);

    if (targetSnap.empty) return res.status(404).json({ error: 'Produto não encontrado' });

    const targetProduct = { id: targetSnap.docs[0].id, ...targetSnap.docs[0].data() };
    const allProducts = catalogSnap.docs
      .map(d => ({ id: d.id, ...d.data() }) as any)
      .filter(p => {
        const hasImage = p.images && p.images.length > 0;
        const showsInCatalog = p.extras?.showInCatalog !== false;
        const hasStock = p.allowBackorder || !p.controlStock || (Number(p.stock) > 0);
        return p.active === true && hasImage && showsInCatalog && hasStock;
      });

    // 2. Executar regras locais de relevância e disponibilidade
    const aiRecommendation = await aiService.suggestRelatedProducts(targetProduct, allProducts);

    // 3. Cruzar IDs com objetos reais
    const suggestedProducts = aiRecommendation.rankedIds
      .map(id => allProducts.find(p => p.id === id))
      .filter(p => !!p);

    res.json({
      mensagem: aiRecommendation.mensagem,
      produtos: suggestedProducts.map(p => {
        const mainImage = (p as any).images?.find((img: any) => img.isMain)?.url || (p as any).images?.[0]?.url || (p as any).imageUrl || (p as any).image || '';
        return {
          id: (p as any).id,
          name: (p as any).name,
          price: (p as any).price,
          promoPrice: (p as any).promoPrice,
          imageUrl: mainImage,
          category: (p as any).categoryId || (p as any).category || '',
          categoryId: (p as any).categoryId || '',
          seo: (p as any).seo || null
        };
      })
    });
  } catch (error: any) {
    console.error('[SUGGEST_RELATED][ERROR]', error.message);
    res.status(500).json({ error: error.message });
  }
};

export const generateHomeCuratory = async (req: Request, res: Response) => {
  try {
    const productsRef = collection(db, 'products');
    const snap = await getDocs(query(productsRef, where('active', '==', true), limit(300))); // get enough to curate
    const all = snap.docs
      .map(d => ({ id: d.id, ...d.data() }) as any)
      .filter(p => (p.images && p.images.length > 0) && (p.extras?.showInCatalog !== false));
    
    // Curadoria local, sem serviços de modelos
    const result = await aiService.homeCuratory(all);

    res.json({ success: true, result });
  } catch (error: any) {
    console.error("Erro no generateHomeCuratory:", error);
    res.status(500).json({ error: error.message });
  }
};

export const analyzeCatalog = async (req: Request, res: Response) => {
  try {
    const { products, categories } = req.body;
    const result = await aiService.analyzeCatalog(products, categories);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const generateStrategicReport = async (req: Request, res: Response) => {
  try {
    const { data } = req.body;
    if (!data) {
      return res.status(400).json({ error: 'Dados para análise não fornecidos' });
    }

    // Calcular relatório com os dados enviados pelo painel
    const result = await aiService.generateStrategicReport(data);
    
    res.json({ success: true, result });
  } catch (error: any) {
    console.error("Erro fatal no generateStrategicReport:", error);
    res.status(500).json({ error: error.message });
  }
};

export const rankOffers = async (req: Request, res: Response) => {
  try {
    const { products, force } = req.body;
    if (!products || !Array.isArray(products)) {
      return res.status(400).json({ error: 'Lista de produtos não informada' });
    }
    const rankedIds = await aiService.rankOffers(products, !!force);
    res.json(rankedIds);
  } catch (error: any) {
    console.error('[LOCAL][RANK_OFFERS_CONTROLLER_ERROR]', error.message);
    res.status(500).json({ error: error.message });
  }
};

const GeneratePostsCalendarInput = z.object({
  brandRules: z.string(),
  objectives: z.string(),
  days: z.array(z.string()),
  postsPerDay: z.number().min(1).max(5)
});

export const generatePostsCalendar = async (req: Request, res: Response) => {
  try {
    const { brandRules, objectives, days, postsPerDay } = GeneratePostsCalendarInput.parse(req.body);
    const result = await aiService.generateMarketingCalendarPosts(brandRules, objectives, days, postsPerDay);
    res.json({ success: true, ideas: result.ideas || [] });
  } catch (error: any) {
    console.error('Erro ao preparar modelos de posts:', error);
    res.status(500).json({ error: error.message });
  }
};

export const generateMarketingCopywriting = async (req: Request, res: Response) => {
  try {
    const { topic, tone, ctaGoal, format } = req.body;
    if (!topic) {
      return res.status(400).json({ error: 'O tópico/ideia é obrigatório para gerar copywriting' });
    }
    const result = await aiService.generateMarketingCopywriting(topic, tone, ctaGoal, format);
    res.json(result);
  } catch (error: any) {
    console.error('Erro ao preparar textos de marketing:', error);
    res.status(500).json({ error: error.message });
  }
};

export const generateMarketingImage = async (req: Request, res: Response) => {
  try {
    const { prompt, referenceUrl } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: 'O prompt visual da imagem é obrigatório' });
    }
    const result = await aiService.generateMarketingImage(prompt, referenceUrl);
    res.json(result);
  } catch (error: any) {
    console.error('Não foi possível reutilizar a imagem de marketing:', error);
    res.status(500).json({ error: error.message });
  }
};

export const marketingRewrite = async (req: Request, res: Response) => {
  try {
    const { originalCopy, instruction } = req.body;
    if (!originalCopy || !instruction) {
      return res.status(400).json({ error: 'Texto original e instruções são necessários para reescrever' });
    }
    const result = await aiService.marketingRewrite(originalCopy, instruction);
    res.json(result);
  } catch (error: any) {
    console.error('Erro ao preparar o texto da postagem:', error);
    res.status(500).json({ error: error.message });
  }
};

export const analyzeCandidate = async (req: Request, res: Response) => {
  try {
    const { candidateData, customPrompt } = req.body;
    if (!candidateData) {
      return res.status(400).json({ error: 'candidateData é obrigatório' });
    }
    // Backend busca o prompt administrativo salvo em recruitmentSettings/main
    const settings = await candidateService.getSettings();
    const promptToUse = settings?.promptAnalise || customPrompt;

    const result = await aiService.analyzeCandidate(candidateData, promptToUse);
    res.json(result);
  } catch (error: any) {
    console.error('Erro ao obter dados descritivos do candidato:', error);
    res.status(500).json({ error: error.message });
  }
};

export const recruitmentChat = async (req: Request, res: Response) => {
  try {
    const { messages, interviewId } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Lista de mensagens inválida.' });
    }
    const settings = await candidateService.getSettings();
    if (!settings.isActive) {
      return res.status(400).json({ error: 'O formulário de candidaturas está temporariamente desativado pela gerência.' });
    }

    // Generate/retrieve a session ID for tracking this specific interview state
    const sessionKey = interviewId || req.ip || 'anonymous_interview';

    // Last user message
    const lastUserMsg = messages[messages.length - 1]?.text || '';

    // Import Interview Engine dynamically or require it
    const { interviewEngine } = await import('../services/interviewEngine.js');

    const result = await interviewEngine.processChatMessage(
      sessionKey,
      messages,
      lastUserMsg,
      settings
    );

    res.json({ 
      responseText: result.responseText,
      structuredData: result.state.structuredData,
      nextField: result.state.pendingFields[0] || '',
      missingFields: result.missingFields,
      isComplete: result.isComplete
    });
  } catch (error: any) {
    console.error('Erro no recruitmentChat:', error);
    res.status(500).json({ error: error.message });
  }
};

export const recruitmentExtract = async (req: Request, res: Response) => {
  try {
    const { messages, interviewId } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Lista de mensagens inválida.' });
    }

    let structuredData: any = {};

    // 1. Try to retrieve incrementally extracted state
    if (interviewId) {
      try {
        const { interviewEngine } = await import('../services/interviewEngine.js');
        const state = await interviewEngine.getInterviewState(interviewId);
        if (state && state.structuredData && Object.keys(state.structuredData).length > 0) {
          structuredData = { ...state.structuredData };
        }
      } catch (err) {
        console.warn('[RECRUITMENT_EXTRACT] Failed to fetch pre-extracted state:', err);
      }
    }

    // 2. Perform a final extraction pass using the complete conversation to ensure all 26 fields are populated correctly and any blanks are filled
    const finalExtracted = await aiService.recruitmentExtract(messages);
    
    // Merge them together, prioritizing newly extracted values if they are more complete
    const mergedData = {
      ...finalExtracted,
      ...structuredData
    };

    // Ensure all fields have a value, keeping them empty if not collected
    const allFields = [
      'nomeCompleto', 'idade', 'cidade', 'bairro', 'whatsapp', 'email',
      'disponibilidadeHorarios', 'disponibilidadeSabados', 'disponibilidadeDatasEspeciais', 'disponibilidadePromocoes', 'disponibilidadeLiveShop', 'dataInicio', 'tipoInteresse',
      'experienciaProfissional', 'experienciaAtendimento', 'experienciaVendas', 'experienciaLojaCaixaEstoquePdv', 'experienciaWhatsappComercial', 'ultimaExperiencia', 'cargoUltimaExperiencia', 'tempoPermanencia', 'motivoSaida',
      'facilidadeAprender', 'organizacao', 'trabalhoEquipe', 'confortoProdutosIntimos', 'entendimentoDiscricao', 'clienteIndeciso', 'perguntasIntimas', 'facilidadeRedesSociais',
      'pontoForte', 'pontoDesenvolver', 'expectativaSalarial', 'mensagemFinal'
    ];

    for (const key of allFields) {
      if (mergedData[key] === undefined || mergedData[key] === null) {
        mergedData[key] = '';
      }
    }

    res.json(mergedData);
  } catch (error: any) {
    console.error('Erro no recruitmentExtract:', error);
    res.status(500).json({ error: error.message });
  }
};

export const getRecruitmentSettings = async (req: Request, res: Response) => {
  try {
    const settings = await candidateService.getSettings();
    res.json({
      isActive: settings.isActive,
      recruiterName: settings.recruiterName,
      initialMessage: settings.initialMessage,
      finalMessage: settings.finalMessage,
      lgpdText: settings.lgpdText,
      resumeRequired: settings.resumeRequired,
      selfieRequired: settings.selfieRequired,
      resumeMaxSizeMb: settings.resumeMaxSizeMb,
      resumeAcceptedTypes: settings.resumeAcceptedTypes,
      declarationText: settings.declarationText
    });
  } catch (error: any) {
    console.error('Erro no getRecruitmentSettings:', error);
    res.status(500).json({ error: error.message });
  }
};

export const getRecruitmentState = async (req: Request, res: Response) => {
  try {
    const { interviewId } = req.query;
    if (!interviewId || typeof interviewId !== 'string') {
      return res.status(400).json({ error: 'Parâmetro interviewId é obrigatório.' });
    }
    const { interviewEngine } = await import('../services/interviewEngine.js');
    const state = await interviewEngine.getInterviewState(interviewId);
    res.json({
      state,
      chatMessages: state.chatMessages || []
    });
  } catch (error: any) {
    console.error('Erro no getRecruitmentState:', error);
    res.status(500).json({ error: error.message });
  }
};

export const aiController = {
  generateProduct,
  generateCategory,
  interpretSearch,
  trackClick,
  generateHomeCuratory,
  generateStrategicReport,
  analyzeCatalog,
  botConsult,
  suggestCartComplements,
  suggestRelatedProducts,
  enrichProduct,
  generateEmbedding,
  rankOffers,
  getSearchSuggestions,
  generatePostsCalendar,
  generateMarketingCopywriting,
  generateMarketingImage,
  marketingRewrite,
  analyzeCandidate,
  recruitmentChat,
  recruitmentExtract,
  getRecruitmentSettings,
  getRecruitmentState
};
