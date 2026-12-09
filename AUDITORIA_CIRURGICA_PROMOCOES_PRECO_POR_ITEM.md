# Discreta Boutique — auditoria e implementação da campanha de preços por produto

**Base analisada e preservada:** `discreta-boutique-visual-home-corrigido.zip`, oriundo da correção anterior da vitrine.
**Tela de origem:** `/admin/marketing/promocoes`.

## Diagnóstico do código original

1. O tipo `fixed` em `src/services/promotionService.ts` e `src/hooks/usePromotions.ts` significa **desconto de valor fixo**, igual em cada produto selecionado. Não era possível informar um **preço final diferente por produto**.
2. Em `src/pages/admin/marketing/AdminPromotions.tsx`, a pesquisa de produtos para promoções comuns filtrava principalmente por `name`, sem uma interface eficiente de bipagem e sem preço por linha.
3. A aplicação centralizava o preço da vitrine em `usePromotions`, mas o Visual Home e o catálogo usavam `promoPrice` do cadastro para determinar a seção automática de ofertas. Campanhas em documentos de `promotions` não apareciam necessariamente nessa seção.
4. A inicialização anterior carregava promoções apenas uma vez; campanhas criadas/alteradas com a vitrine aberta poderiam demorar a aparecer, assim como sua virada por data.

## Implementação entregue

- Novo tipo de benefício **Preço Final por Produto (Black Friday)** (identificador `price_list`) no formulário já existente.
- Busca por **SKU, GTIN, código de barras, código interno, nome e descrição**. Leitores que funcionam como teclado e enviam Enter selecionam automaticamente o código **quando não há ambiguidade**; códigos duplicados requerem escolha manual.
- Produto com variações: pode selecionar cada SKU/GTIN da variação e configurar seu preço separadamente.
- Lista editável de itens, com imagem, identificação, preço normal, saldo, preço final, inclusão e exclusão. Não há limite funcional de seis ou 30 itens na lista da campanha.
- Campo de **data inicial e data final**, obrigatório nessa modalidade, com validade inclusiva no calendário **America/Fortaleza**.
- Validações: pelo menos um item; IDs sem duplicação; preço maior que zero e inferior ao preço original; datas em ordem; preço e produto/variação válidos.
- Configuração registrada em `promotions/{id}`, `type: 'price_list'`, `priceItems: [{ productId, variantId?, salePrice }]`; o cadastro de produtos **não é alterado**. Isso elimina a necessidade de restaurar preços manualmente ao terminar a campanha.
- O serviço de preços calcula o **valor final exato** da campanha. Campanhas de lista não acumulam com outros descontos; se duas listas abrangem o mesmo item, prevalece a de **maior prioridade**, ou a **mais barata** no empate. Frete grátis permanece em sua regra separada.
- `usePromotions` recebe mudanças em tempo real do Firestore e reavalia datas pelo menos a cada minuto e ao voltar o foco à janela.
- Home, grid/sections de ofertas, catálogo e Visual Home reconhecem os produtos dessa campanha com os mesmos filtros de estoque, imagem e ativo da vitrine. O cache de Home inclui antecipadamente produtos de campanhas agendadas, para que apareçam na virada da data.
- Ao criar/editar/excluir campanha, solicita-se a atualização do cache público; se ela falhar, o painel mostra **aviso**, em vez de apenas sucesso silencioso.
- Tela de produto com variações usa o preço válido de cada variação inclusive no seletor, subtotal e carrinho.
- O carrinho online registra o vínculo com a campanha e **revalida o preço no Firestore no início do fechamento**, bloqueando o fechamento quando a campanha expira ou o valor mudou.

## Como usar

1. Abra **Admin → Marketing → Promoções → Nova Promoção**.
2. Dê nome à promoção, por exemplo `Black Friday 2026`, e em Tipo de Benefício escolha **Preço Final por Produto (Black Friday)**.
3. No novo seletor, bipe ou digite SKU, GTIN, código ou nome. Clique no resultado se a busca for ambígua.
4. No produto incluído, informe o **preço de venda final**. Exemplo: de R$ 79,90 para R$ 39,90, informar `39.90` no campo.
5. Repita para quantos produtos desejar e configure as datas inicial e final.
6. Deixe **Promoção Ativa** marcada e salve. Confira a oferta pública na Home, no catálogo e na página do produto.
7. Se houver aviso de falha de cache, abra **Marketing → Visual Home** e regenere o cache, verificando se a vitrine foi atualizada.

## Testes locais efetivamente realizados

- `scripts/test-price-list-promotion.cjs`: **13 testes passaram** (fuso horário, datas inclusivas, prioridade, empates, isolamento de variação, preço final, busca normalizada, elegibilidade Home).
- `scripts/test-catalog-search.cjs`: **7 cenários existentes passaram**.
- Parse TypeScript/TSX: **308 arquivos examinados, zero erros sintáticos**.
- **Limitação importante:** não foi possível executar `npm run build` / TypeScript completo neste ambiente, porque o `npm ci` não concluiu: o registro npm retornou `EAI_AGAIN` e faltaram definições de `vite/client` e `node`. Também não houve teste com os documentos reais do Firebase, leitores físicos ou pagamento real. Publicar primeiro em homologação.

## Atenções de produção

**SEGURANÇA CRÍTICA JÁ EXISTENTE:** `firestore.rules` continha `allow read, write: if true` em `promotions/{doc}`, `products/{doc}` e várias outras coleções. Isso significa que clientes não autenticados podem tentar modificar registros de preços/promoções diretamente. Não alteramos as regras indiscriminadamente, pois o projeto possui fluxo de usuários/perfis que exige auditoria própria. **Antes de usar promoções para cobrar clientes reais, proteja essas gravações com autorização de servidor e regras por papel validadas.** O preço final do pedido também precisa ser recalculado no backend confiável na criação/aceite do pedido; a verificação do carrinho incluída aqui é uma proteção de UX, não substitui segurança antifraude.

**ES​​COPO:** a campanha foi integrada ao catálogo/vitrine e carrinho **online**. O PDV da loja física usa outro fluxo de precificação e **não recebeu alteração automática** para essa nova modalidade. Para Black Friday simultânea na loja física, é necessário estender as regras ao PDV com proteção e auditoria de caixa.

**ESTOQUE:** campanhas podem conter itens esgotados para ativar quando repostos; a vitrine automática oculta itens sem saldo/sem imagem/inativos. Para produtos com variações, a Home utiliza as informações de estoque e imagem do registro principal; confirmar o saldo agregado de variações no seu Firebase real.

**OBSERVAÇÃO:** o pacote mantém a configuração Firebase e os módulos anteriores, inclusive a correção já entregue do Visual Home. Nada foi gravado em produção ou publicado automaticamente.
