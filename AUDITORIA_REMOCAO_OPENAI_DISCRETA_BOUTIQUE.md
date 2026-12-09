# Auditoria cirúrgica — remoção integral da API OpenAI — Discreta Boutique

**Projeto de origem:** `discreta-boutique (7).zip` (enviado pelo usuário)

**Objetivo:** remover a integração com a OpenAI e a dependência de modelos externos, mantendo a vitrine, o PDV, campanhas, produtos/variações, Firestore, administração e publicação pelo Google AI Studio → Cloud Run.

## Resultado técnico

- O pacote não contém importação do SDK OpenAI, dependência `openai` em `package.json`, referência `node_modules/openai` no lockfile, chave `OPENAI_API_KEY` ou endpoint `api.openai.com` nos arquivos executáveis.
- A Home **não envia a lista de produtos a serviços de IA** para reorganização. A ordenação segue os campos e modos cadastrados no Visual Home: seleção manual, produtos em promoção, categoria, destaques, recente, mais vendidos, visualizações, estoque, preço, desconto e modo aleatório **somente quando esse modo foi selecionado nas configurações**.
- A área `Ofertas Imperdíveis` passou a usar a seleção promocional configurada localmente. Seções antigas que tiverem a fonte técnica `ai_recs` continuam funcionando, mas sua recomendação passa a ser calculada localmente, sem requisição a qualquer API de modelo.
- A antiga curadoria externa salva em `ai_curation/home` não participa mais da montagem da Home. Dados legados de Firestore não foram apagados.
- Removida a requisição do navegador `/api/ia/ranquear-ofertas` feita pelo carrossel de ofertas. Esse endpoint permanece disponível **somente por compatibilidade**, implementado com funções locais, caso algum código antigo ainda o invoque.
- Os serviços internos anteriores foram trocados por modelos determinísticos sem rede: textos-base e SEO de produtos e categorias, interpretação de busca, palavras-chave, ideias de postagem, roteiros e modelos de blog, relatório numérico, sugestões de complementos do carrinho e produtos relacionados.
- Sugestões do carrinho não usam mais desempate aleatório e não devem relaxar as restrições de estoque/imagem em caso de lista vazia.
- A coleta para candidaturas continua pelas perguntas configuradas e validações locais. A saída de análise administrativa **não inventa um parecer**: mostra “Não avaliado”, exigindo decisão humana.
- Geração **inédita** de imagem por IA foi desativada. Os formulários podem reutilizar a URL de uma imagem legítima, própria ou já cadastrada; sem imagem de origem o recurso informa a limitação. Nenhuma geração de imagem é simulada.

## Compatibilidade importante

- As rotas `'/api/ia/*'`, `'/api/admin/blog/generate-ai'`, `'/api/admin/blog/generate-cluster-ai'` e nomes legados em certos campos/coleções são mantidos para que frontend e registros Firestore já existentes não quebrem. Os nomes dessas rotas **não significam que a OpenAI continue integrada**: os manipuladores são locais e não chamam modelos externos.
- As configurações de Firebase, scripts de Cloud Run (`cloudbuild.yaml`, comando build e servidor), PDV e lógica financeira não foram removidos ou reconfigurados.
- Registros antigos de conteúdo gerado por IA, descrições, imagens ou histórico permanecem no seu banco até que sejam excluídos manualmente. Eles não significam uma chamada ativa à OpenAI.
- Retirar as referências do código **não remove** automaticamente segredo/chave que já esteja configurado no serviço Cloud Run ou nos Secrets do Google Cloud. Depois de publicar e validar o app, revogue a chave no provedor e remova a variável `OPENAI_API_KEY` das configurações do Cloud Run para evitar armazenamento desnecessário.

## Arquivos e módulos principais alterados

- `src/pages/store/HomePage.tsx`, `src/components/home/ImperdiveisCarousel.tsx`
- `src/services/homeCacheService.ts`, `src/services/visualHomeService.ts`, `src/pages/admin/marketing/AdminVisualHome.tsx`
- `src/server/services/aiService.ts`, `src/server/controllers/aiController.ts`
- `src/server/services/interviewEngine.ts`, `src/server/services/blogAiService.ts`
- `src/modules/instagramMarketing/services/LocalContentService.ts`, `LocalImageService.ts` e seus consumidores
- Painéis administrativos de produtos, categorias, marketing, blog, recrutamento e relatórios
- `package.json`, `package-lock.json`, `bun.lock`, `.env.example`
- `scripts/test-local-rules.cjs` (novo, executável por `npm run test:local`)

## Verificações concluídas

- `npm run test:local`: **15 testes passaram** (regras locais de produtos, busca, disponibilidade, conteúdo, imagem, blog, ausência do SDK).
- `npm run test:catalog`: **7 cenários passaram**.
- `npm run test:campaign`: **13 cenários passaram** (campanhas, variações, preços).
- Análise de sintaxe TypeScript/TSX por transpiler: **311 arquivos examinados; nenhum erro de sintaxe**.
- Varredura estática dos arquivos executáveis e lockfiles: **nenhuma integração direta com a API OpenAI encontrada**.
- **Limitação:** a instalação de dependências via npm falhou neste ambiente (`npm error Exit handler never called!`), impedindo o `npm run build` completo e os testes reais com Firebase/Cloud Run. A verificação de sintaxe não substitui a checagem de tipos e a compilação Vite/esbuild. Portanto, nenhum deploy em produção foi executado ou garantido.

## Passos recomendados antes de publicar

1. Importe **este ZIP completo**, sem misturar arquivos de versões anteriores, no Google AI Studio.
2. Execute `npm ci` e `npm run build` no ambiente com acesso ao registro npm. Execute, se disponível, `npm run test:local`, `npm run test:catalog` e `npm run test:campaign`.
3. Confira o Visual Home com uma seção de cada tipo: promoção, manual, categoria, mais vendidos, recentes e recomendados. Verifique as regras de estoque e imagens.
4. Publique no Cloud Run e clique em **Marketing → Visual Home → Regenerar cache da Home**; o esquema de cache subiu da versão 2 para 3 para invalidar ordenações antigas.
5. Teste vitrine e página de detalhes (produto normal e variação), PDV e carrinho; monitore console e logs Cloud Run para verificar que não existem requisições falhas a provedores de modelos.
6. Somente após esses testes, remova `OPENAI_API_KEY` no Cloud Run/Secrets e revogue a chave antiga no fornecedor.

**Nota:** a remoção de IA muda necessariamente algumas funcionalidades criativas. As funcionalidades de negócio e apresentação do catálogo foram preservadas na estrutura, mas modelos locais não têm capacidade equivalente de escrever textos inéditos contextuais complexos ou criar imagens novas. Revise conteúdo antes de publicar.
