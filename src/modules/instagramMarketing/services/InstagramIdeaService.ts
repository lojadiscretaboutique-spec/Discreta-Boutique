import { LocalContentService } from './LocalContentService.js';
import { InstagramSuggestion } from '../types/index.js';

export class InstagramIdeaService {
  private contentService: LocalContentService;

  constructor() {
    this.contentService = new LocalContentService();
  }

  async generateWeeklyIdeas(
    userDescription: string, 
    type: 'feed' | 'story' | 'reels',
    brandKitPrompt?: string,
    quantity?: number
  ): Promise<InstagramSuggestion[]> {
    if (!userDescription || userDescription.trim() === '') {
      throw new Error('A descrição ou tema semanal de ideias não pode estar vazia.');
    }
    
    return await this.contentService.generateIdeas(userDescription, type, brandKitPrompt, quantity);
  }
}
