# Central de Exportação — Discreta Boutique → Balcão Vitrine

Base: discreta-boutique (8).zip, fornecido em 08/12/2026.
Referência de destino efetivamente aberta: balcao-vitrine-controle-de-caixa-hotfix-deploy.zip, recuperado da biblioteca. O gerador `lib/catalog-workbook.mjs` foi copiado sem alterações; seu conteúdo é idêntico ao original. Não foi possível materializar o ZIP posterior `balcao-vitrine-baileys7-hotfix-deploy.zip` da biblioteca. A compatibilidade comprovada limita-se ao importador da referência aberta.

## Uso
1. Implante este ZIP como nova versão da Discreta Boutique (mantenha o ZIP original para reversão).
2. Entre com a conta proprietária oficial e acesse Administração > Produtos > Exportar para o Balcão Vitrine.
3. Aguarde a consulta; configure os filtros e aplique. É possível escolher várias categorias principais/subcategorias, combinar critérios, escolher a categoria que será gravada e selecionar/desmarcar produtos em todas as páginas. A opção de variações filtradas aplica-se ao estoque.
4. Confira a prévia. Os registros com erros não entram no arquivo; confirme sua exclusão e os avisos antes de baixar. Para atualizar o saldo consultado, clique Atualizar catálogo.
5. Baixe o XLSX e importe-o no Balcão Vitrine, preferencialmente no modo criar novos produtos para a migração inicial. Confira a prévia do destino e confirme a importação. Os produtos recém-importados entram inativos.

## Regras e limites
- Mesmo gerador oficial: Produtos (47 colunas), Variações (10 colunas), Instruções. Identificadores internos de destino (`id`) ficam vazios. A referência DB-<ID de origem> liga produto e variações. SKU e código de barras são texto; não são tratados como números no XLSX.
- Origem de estoque: saldo do produto simples ou soma de variações ativas. A subcoleção `products/{id}/variants` é a fonte real. A opção de estoque filtrado não gera variações órfãs. Saldos negativos são bloqueados preventivamente (o destino depende de configuração). Produtos sem controle de estoque são sinalizados.
- Categoria interna: categoria principal ou raiz, conforme seleção; o destino aceita uma categoria por produto, não a classificação comercial do marketplace. Demais categorias não são migradas.
- Promoção: preço cadastral, não campanhas temporárias/marketing. Datas de promoção não são transferidas. O destino não possui preço promocional, custo, código de barras ou imagem individual por variação. Não substituímos o SKU pelo GTIN. A prévia informa os campos não suportados. Preços normais são preservados. Preço de variação zero é tratado como herança no destino.
- Imagens: até três URLs HTTPS do cadastro, sem copiar ao Storage; acesso público real e expiração não são verificados. A referência do destino admite menos imagens em segmentos específicos. Não apague o armazenamento de origem antes de verificar as imagens no novo sistema.
- Especificações: até 12 pares de características; descrição até 1.000 caracteres; truncamentos/omissões de campos mapeados são sinalizados. Campos técnicos exclusivos de alimentação/artesanato ficam vazios. Alguns campos exclusivos da origem (SEO, extras, campanhas, dados históricos, métricas) não pertencem ao modelo de importação.
- Limites do importador: 5.000 produtos, 25.000 variações, 120 variações por produto e 32 MB por XLSX. O plano do destino, duplicidades já existentes e segmento também são validados no próprio destino. Exportações maiores devem ser divididas.
- Consulta somente leitura, por endpoint protegido por ID token Firebase verificado (incluindo revogação) e UID da conta proprietária oficial; nenhum arquivo permanente no Storage, nenhuma escrita de produto/estoque, nenhuma alteração no Balcão Vitrine. As regras originais do Firestore são permissivas e não foram corrigidas nesta entrega para evitar mudanças de escopo. Não confiar em papéis gravados nos documentos publicamente editáveis. A nova funcionalidade não resolve a exposição preexistente.
- Consulta administrativa é realizada uma vez ao abrir/atualizar a central; filtros e geração em memória no navegador, sem reler Firestore a cada filtro. A consulta não é um snapshot transacional global; evite vendas/edições durante a migração e atualize antes de baixar. Pode gerar custos de leitura conforme tamanho do catálogo. Limites defensivos de consulta: 20 mil produtos, 10 mil categorias, 100 mil variações.

## Arquivos
- Alterados: `server.ts`, `src/pages/admin/AdminProducts.tsx`.
- Novos: `src/server/routes/catalogExportRoutes.ts`, `src/pages/admin/AdminCatalogExport.tsx`, `src/lib/catalogExport/export.mjs` e declaração `.d.mts`, `src/lib/catalogExport/catalog-workbook.mjs` e declaração `.d.mts`, `scripts/test-catalog-export.mjs`, este relatório.
- Sem mudanças em dependências, configurações, credenciais, regras de banco ou demais módulos.

## Validação executada
- `node --test scripts/test-catalog-export.mjs`: 5 testes passaram (estrutura oficial, referência, categoria, estoque, filtros combinados, variações, status, duplicidade, erros, zeros à esquerda e segurança contra fórmulas).
- Teste de integração isolado com o código real de `previewImport`/`confirmJob`/`processJob` do Balcão Vitrine e fixture de Firestore em memória: 1 teste passou, 2 produtos criados, 2 variações, zero erros, categoria, preço promocional, código de barras e estoque conferidos; novos produtos inativos. O XLSX produzido é byte a byte idêntico ao gerado pelo gerador original com os mesmos dados. A planilha foi inspecionada como ZIP/XML e as três abas confirmadas. O teste de integração alimenta o importador com as linhas mapeadas, não uma sessão de navegador real.
- Transpilação sintática dos quatro arquivos TS/TSX envolvidos: sem diagnósticos de sintaxe. `node --check` dos módulos mjs: passou.
- Build completo: NÃO realizado com sucesso. `npm ci --offline` falhou por pacote ausente no cache (ENOTCACHED: zwitch); `npm run build` não encontrou Vite. Dependências não estavam instaladas e a instalação online não foi concluída no ambiente. Execute `npm ci && npm run build` no ambiente de implantação para homologar a compilação.
- Não houve acesso ao Firestore de produção, implantação, teste de interface em navegador autenticado ou validação de URLs reais. Faça uma primeira exportação/importação de poucos produtos antes da migração em massa.
