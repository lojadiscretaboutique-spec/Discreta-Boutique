# Discreta Boutique — Auditoria cirúrgica do Visual Home
Data: 23/11/2026
Escopo: Marketing → Visual Home → Edição da seção → Regra de Seleção: Produtos em Promoção.

## Causas confirmadas no ZIP original
1. `src/components/home/ProductCarousel.tsx` inicializava somente 6 produtos e, em orientação vertical (grade), não havia scroll que acionasse o carregamento dos próximos. Resultado: a grade não crescia mesmo recebendo mais produtos.
2. `src/pages/store/HomePage.tsx` consultava somente 40 produtos ativos inicialmente e 150 no carregamento completo. `src/services/homeCacheService.ts` também estava limitado a 150. Promoções existentes fora dessa amostra jamais chegavam à seção.
3. `src/services/homeCacheService.ts` não preservava a flag `onSale` na versão resumida, e filtrava ofertas por critérios diferentes da Home. Os dados de promoção podiam não ser reconhecidos.
4. `src/pages/admin/marketing/AdminVisualHome.tsx` restringia o campo de limite máximo a 30 e a prévia aplicava limite mesmo para a regra automática de promoções.
5. `src/services/cacheService.ts`: a regeneração do cache após salvar a seção era disparada sem aguardar sua conclusão, possibilitando resposta de salvamento enquanto a Home pública ainda estava desatualizada.
6. `src/pages/store/HomePage.tsx` utilizava o carrossel especial mesmo quando a seção Ofertas havia sido definida como grade. O botão de navegação do carrossel especial também não expandia os quatro primeiros produtos em certas larguras.

## Correção aplicada
- Criada uma regra unificada de elegibilidade: `active === true`, saldo `stock > 0`, ao menos uma imagem cadastrada, preço promocional positivo e inferior ao preço original, produto não oculto do catálogo.
- Produtos com `promoPrice` ou formato legado `promotionalPrice` são buscados por consultas específicas, sem depender do limite de 150 produtos da Home. Os resultados são deduplicados e o preço promocional é normalizado.
- O modo `promo` ignora o limite visual e inclui todos os elegíveis. Para outras fontes, `limit = 0` significa sem limite.
- Em orientação vertical, a grade apresenta todos os itens recebidos; horizontal mantém carregamento incremental.
- O modo grade configurado em Ofertas respeita a orientação, sem forçar o carrossel premium.
- A regeneração do cache é aguardada durante o salvamento de uma seção. A interface comunica falha se não for possível concluir a atualização.
- A versão do cache foi incrementada para 2: caches antigos incompletos são ignorados, disparando consulta alternativa até haver cache regenerado.
- A versão compactada dos produtos do cache armazena apenas a imagem principal, diminuindo o risco de ultrapassar o limite de tamanho de documento do Firestore.
- Ajustada a prévia e o contador do administrador para exibir os produtos promocionais elegíveis.

## Verificações locais
- Executado `node --experimental-strip-types scripts/test-home-promotions.mjs` com 17 verificações (incluindo simulação com 83 produtos e limite previamente definido como 6/30): aprovado.
- Arquivos TypeScript/TSX alterados analisados pelo transpilador TypeScript: nenhuma falha de sintaxe.
- Não foram alterados `firebase-applet-config.json`, `firebase.json`, `firestore.rules`, autenticação, pagamentos, rotas, banco de dados, catálogo de produtos ou conteúdo real do Firebase.

## Limites desta auditoria
- O ZIP contém código, não o conjunto real de documentos Firestore. Por isso não é possível afirmar que todos os 83 produtos mencionados atendam aos critérios sem consultar o banco real.
- Não foi realizado build completo do projeto nem teste E2E, pois as dependências npm não acompanham o ZIP.
- Não foi feito deploy nem escrita no Firebase.

## Como ativar e validar
1. Importe o ZIP corrigido no Google AI Studio, preservando a configuração Firebase do projeto original.
2. Faça o deploy da nova versão.
3. Entre em Marketing → Visual Home; na seção desejada selecione `Produtos em Promoção`, marque `Grid Fixo` se deseja grade e clique `Salvar Alterações`. O salvamento agora aguarda a regeneração do cache.
4. Abra a Home pública em nova aba anônima ou atualize a página: confira o total de itens exibidos na grade e compare com os produtos ativos, em estoque, com imagem e desconto válido do Firestore.
5. Se a lista real não atingir 83, verifique quais produtos possuem preço promocional válido, estoque positivo, imagem cadastrada e `extras.showInCatalog` diferente de `false`.

Observação técnica: não é necessário publicar novas regras Firestore ou criar índice composto para as consultas de promoções incluídas (consultas independentes sobre campos individuais).
