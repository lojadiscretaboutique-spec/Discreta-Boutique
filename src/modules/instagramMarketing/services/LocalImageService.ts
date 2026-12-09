/** Não fabrica imagens sem serviço de geração. Permite reaproveitar imagem própria enviada. */
export class LocalImageService {
  async describeReferenceImage(_imageUrl: string): Promise<string> { return 'Imagem fornecida pelo administrador.'; }
  async generateImage(_theme: string, _referenceDescription: string, _index=1, _total=1, _brandKitPrompt?: string): Promise<string> {
    throw new Error('Geração de imagem automática removida. Use imagens próprias ou já cadastradas.');
  }
  async generateImagesForPost(_theme: string, imageModel: string, mode: string, _brandKitPrompt?: string): Promise<string[]> {
    if (imageModel && (/^https?:\/\//i.test(imageModel) || /^data:image\//i.test(imageModel))) return [imageModel];
    throw new Error('Selecione ou envie uma imagem para a postagem. A geração automática de imagens não está disponível.');
  }
}
