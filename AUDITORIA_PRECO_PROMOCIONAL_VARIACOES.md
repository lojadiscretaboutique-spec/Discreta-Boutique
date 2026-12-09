# Auditoria cirúrgica — preço promocional em produtos com variações

**Sistema:** Discreta Boutique  
**Base analisada:** `discreta-boutique (6).zip` (arquivo novo enviado pelo usuário)  
**Data:** 26/11/2026

## 1. Defeito confirmado

A vitrine exibia um produto com promoção, mas a página de detalhes perdia o desconto ao selecionar uma variação. Em `src/pages/store/ProductPage.tsx`, o card do catálogo trabalha com `product.promoPrice` (preço promocional do produto pai), enquanto os cálculos da página de detalhes utilizavam `selectedVariant.promoPrice`, `variant.promoPrice` e `v.promoPrice` sem herdar o preço do produto principal. Como a maioria das variações não tem `promoPrice` próprio, o preço promocional se perdia.

O defeito ocorria em quatro pontos do detalhamento: valor principal, preço de cada variação, subtotal de variações e valor inserido no carrinho. Em consequência, o valor do carrinho poderia divergir da vitrine.

## 2. Correção implementada

Criada uma regra única (`resolveVariantCatalogPromoPrice`) que:

- Usa o preço promocional individual da variação quando ele é válido e menor que o preço-base daquela variação.
- Na ausência de promoção válida na variação, **herda o preço promocional do produto pai** quando ele é positivo e inferior ao preço-base da variação.
- Não transforma valores zerados, negativos, inválidos ou superiores ao preço de tabela em descontos.
- **Não altera o preço-base nem escreve no banco de dados.**

Os quatro pontos de preço da página de detalhes passaram a usar `getVariantPricing`, que combina a herança acima com o cálculo central `calculateProductPrice`. O `variantId` continua sendo enviado ao mecanismo de promoções, de modo que as campanhas com preço fixo para variações específicas conservam sua prioridade e validade. Os metadados promocionais enviados ao carrinho também foram alinhados.

A interface do `PromotionContext` passou a declarar explicitamente o identificador opcional da variação, já aceito pelo cálculo real.

## 3. Arquivos alterados

- **Modificado:** `src/pages/store/ProductPage.tsx`
- **Modificado (tipagem):** `src/contexts/PromotionContext.tsx`
- **Novo:** `src/lib/variantPromotionPrice.ts`
- **Novo (testes):** `scripts/test-variant-promo-inheritance.cjs`

Os demais arquivos originais do projeto foram preservados. As configurações de Firebase, as regras, o servidor e os scripts de deploy não foram modificados.

## 4. Testes e limitações

**Executados e aprovados:**

- 13 verificações da herança de preço promocional em variações, inclusive preço próprio, preço herdado, preço inválido e pontos de integração da página.
- 13 verificações preexistentes das campanhas por lista de preços, prioridade e datas.
- 7 cenários preexistentes de pesquisa do catálogo.
- 309 arquivos TS/TSX analisados sintaticamente, sem erros de análise.
- Conferência de preservação dos arquivos originais.

**Não validado neste ambiente:** compilação completa do projeto (`npm run build`), execução no navegador, dados reais do Firestore e deploy do Cloud Run; as dependências do projeto não estavam instaladas localmente. O teste autônomo anterior `test-home-promotions.mjs` não executou no Node usado aqui porque importa diretamente um `.ts`; a regra de promoção da Home foi validada no conjunto de testes de campanhas. Isso não indica erro novo na funcionalidade corrigida.

## 5. Validação recomendada no AI Studio

1. Importe o novo ZIP e execute a compilação antes de publicar no Cloud Run.
2. Abra um produto simples em promoção para conferir a manutenção do preço.
3. Abra um produto com duas variações e `promoPrice` apenas no produto pai; confira o preço promocional no cabeçalho e em cada variação.
4. Escolha quantidades de variações diferentes; confira o subtotal e o preço do carrinho.
5. Teste uma campanha ativa com preço especial de uma variação; o preço específico da campanha deve continuar prevalecendo.
6. Teste uma promoção encerrada: preços normais sem alteração dos registros do produto.
7. Após publicar, recarregue a vitrine e o PWA para evitar visualizar uma versão anterior em cache.

**Importante:** não houve acesso nem alterações ao banco de dados da loja em produção.
