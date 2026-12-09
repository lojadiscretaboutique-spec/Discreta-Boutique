/** Gerador local de rascunhos por modelos, sem API de terceiros. */
import { InstagramSuggestion, StoriesSequence, ReelsStructure } from '../types/index.js';
const topic = (v: string) => String(v || 'Novidades da Discreta Boutique').trim().slice(0, 180);
export class LocalContentService {
  async generateIdeas(context: string, sectionType: 'feed' | 'story' | 'reels', _brandKitPrompt?: string, quantity: number = 10): Promise<InstagramSuggestion[]> {
    const base = topic(context);
    const styles = ['Novidade', 'Destaque', 'Conheça', 'Seleção especial', 'Detalhes', 'Benefícios', 'Como escolher', 'Disponibilidade', 'Aproveite', 'Confira'];
    return Array.from({length: Math.min(30, Math.max(1, Number(quantity) || 10))}, (_, i) => ({
      titulo: `${styles[i%styles.length]}: ${base}`,
      descricao: `✨ ${base}\n\nConfira os detalhes e as opções disponíveis na Discreta Boutique.\n\nAcesse o catálogo ou fale com nossa equipe para saber mais.`,
      hashtags: ['discretaboutique','icoce','novidades']
    }));
  }
  async generateStorySequence(title: string, description: string, _brandKitPrompt?: string): Promise<StoriesSequence> {
    const t = topic(title);
    return {telas:[
      {tipo:'chamada',fala:`Você já conhece ${t}?`, texto_tela:t},
      {tipo:'detalhes',fala:description || `Saiba mais sobre ${t}.`,texto_tela:'Conheça os detalhes'},
      {tipo:'catalogo',fala:'Veja as opções disponíveis no catálogo.',texto_tela:'Confira o catálogo'},
      {tipo:'atendimento',fala:'Tire suas dúvidas com a nossa equipe.',texto_tela:'Atendimento discreto'},
      {tipo:'cta',fala:'Acesse o link do perfil.',texto_tela:'Acesse nosso catálogo'}
    ]};
  }
  async generateReelsScript(title: string, description: string, _brandKitPrompt?: string): Promise<ReelsStructure> {
    const t = topic(title);
    return {tema:t, roteiro:`1. Mostrar o tema: ${t}.\n2. Apresentar informações reais.\n3. Convidar a consultar o catálogo.`,
      falas:description || `Conheça ${t} na Discreta Boutique.`, descricao:`${t}. Confira no catálogo da Discreta Boutique.`,
      hashtags:['discretaboutique','novidades'], sugestao_audio:'Áudio original ou autorizado'};
  }
}
