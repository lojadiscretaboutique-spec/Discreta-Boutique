export interface GeneratedProductContent {
  titulo: string;
  descricao_curta: string;
  descricao_longa: string;
  meta_title: string;
  meta_description: string;
  palavras_chave: string[];
  sinonimos?: string[];
  termos_busca?: string[];
}

export interface GeneratedCategoryContent {
  descricao_curta: string;
  descricao_completa: string;
  meta_titulo: string;
  meta_descricao: string;
  palavras_chave: string[];
}

export const aiFrontendService = {
  /**
   * Generates product content (descriptions, meta tags, etc.) via backend local
   */
  async generateProductContent(nome: string, categoria: string | string[], descricao?: string): Promise<GeneratedProductContent> {
    const response = await fetch('/api/ia/gerar-produto', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome, categoria, descricao })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Falha ao gerar conteúdo do produto com regras locais');
    }

    return await response.json();
  },

  /**
   * Generates category content via backend local
   */
  async generateCategoryContent(nome: string, slug?: string, existingDesc?: string): Promise<GeneratedCategoryContent> {
    const response = await fetch('/api/ia/gerar-categoria', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome, slug, existingDesc })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Falha ao gerar conteúdo da categoria com regras locais');
    }

    return await response.json();
  },

  /**
   * Enriches product data by generating keywords, synonyms and common search terms via backend local
   */
  async enrichProduct(title: string, description: string): Promise<{keywords: string[], synonyms: string[], searchTerms: string[]}> {
    const response = await fetch('/api/ia/enriquecer-produto', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description })
    });

    if (!response.ok) {
       const error = await response.json();
       throw new Error(error.error || 'Falha ao enriquecer produto com regras locais');
    }

    return await response.json();
  },

  /**
   * Generates a semantic embedding for a product or query via backend local
   */
  async generateEmbedding(text: string): Promise<number[]> {
    try {
      const response = await fetch('/api/ia/gerar-embedding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });

      if (!response.ok) {
        throw new Error('Falha ao gerar embedding com regras locais');
      }

      return await response.json();
    } catch (error) {
      console.error("Erro ao gerar embedding com regras locais via Backend:", error);
      return [];
    }
  },

  /**
   * Interprets a search query to identify semantic intention and categories
   */
  async interpretSearch(busca: string): Promise<{ searchId: string; interpretacao: any }> {
    const response = await fetch('/api/ia/interpretar-busca', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ busca })
    });

    if (!response.ok) {
      throw new Error('Falha ao interpretar busca');
    }

    return await response.json();
  },

  /**
   * Tracks a click on a search result to improve ranking
   */
  async trackSearchClick(searchId: string, productId: string): Promise<void> {
    await fetch('/api/ia/registrar-clique', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ searchId, productId })
    });
  },

  /**
   * Gets search suggestions and product previews based on previous successful searches and current inventory
   */
  async getSearchSuggestions(q: string): Promise<{ suggestions: string[], products: any[] }> {
    const response = await fetch(`/api/ia/search-suggestions?q=${encodeURIComponent(q)}`);
    if (!response.ok) return { suggestions: [], products: [] };
    return await response.json();
  },

  /**
   * Evaluates a candidate using local rules based on standard or configurable prompt
   */
  async analyzeCandidate(candidateData: any, customPrompt?: string): Promise<any> {
    const response = await fetch('/api/ia/analisar-candidato', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidateData, customPrompt })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Falha ao analisar candidato com IA');
    }

    return await response.json();
  }
};
