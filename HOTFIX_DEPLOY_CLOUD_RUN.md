# Hotfix de implantação — Discreta Boutique

Base: discreta-boutique-exportacao-balcaovitrine.zip. O código da central de exportação não foi alterado.

## Causa
O log recebido mostra Build e Push concluídos e falha em `gcloud.run.services.update` por `run.googleapis.com/sources`. O serviço atual usa `image: scratch`, anotações `base-images` e `sources`, runtimeClassName de atualização da imagem base e um comando de origem legado. O cloudbuild.yaml anterior usava `gcloud run deploy`, diferente do comando observado no log. Isso sugere, mas não comprova, que o gatilho ignora o YAML do repositório.

## Uso pelo console (sem Cloud Shell)
1. Publique este ZIP no projeto/repositório da Discreta Boutique pelo fluxo habitual.
2. Em Cloud Build > Gatilhos, localize o gatilho que implantou discreta-boutique. Edite somente a configuração de build: tipo arquivo de configuração do Cloud Build (YAML/JSON), local Repositório, caminho `/cloudbuild.yaml` (ou `cloudbuild.yaml` se a interface já mostrar a barra). Preserve repositório, branch, região, conta de serviço e demais opções.
3. Execute o gatilho para o commit atualizado. Confirme que existe a etapa `Deploy-YAML-hotfix`. Se não existir, o gatilho não está executando este arquivo.
4. Confira a revisão no Cloud Run e faça um teste com poucos produtos na central de exportação.

O gatilho deve ter as permissões já usuais para ler e atualizar o serviço Cloud Run, usar sua conta de serviço, gravar imagens e logs. Nenhuma permissão nova é concedida pelo script. Não salve configuração do serviço ou valores de segredos no Git. Não altere a IAM ou o tráfego manualmente para contornar falhas.

## Implementação
- `cloudbuild.yaml`: build, push e deploy por script de atualização do serviço existente.
- `scripts/deploy-cloud-run.py`: exporta a configuração atual pelo gcloud, remove somente os metadados antigos de origem/imagem base, remove os overrides antigos de inicialização durante a migração, substitui a imagem e permite gerar novo nome de revisão. Preserva configurações atuais, IAM não é editada, e o tráfego declarado é mantido. Valida com `gcloud run services replace --dry-run` antes de aplicar. Usa arquivo temporário privado, removido ao terminar. Não imprime o YAML ou os valores de ambiente.
- `Dockerfile`: adicionado porque não existia no ZIP anterior; build Node 22 com lockfile, `npm run build`, imagem runtime com dist, dependências e configuração Firebase. CMD igual ao log: `node dist/server.cjs`.
- `.dockerignore`: exclui variações de arquivos .env locais.
- `scripts/test-deploy-cloud-run.py`: 6 testes simulados.

## Validação
6 testes do script aprovados; YAML analisado com PyYAML; 5 testes da exportação aprovados. Docker e gcloud não estão disponíveis no ambiente local; build Docker novo, validação real da API e deploy em produção não foram executados. A conta usada pelo Cloud Build e o gatilho real não foram inspecionados. A atualização do gatilho pode ser necessária mesmo após publicar o ZIP; um arquivo local não consegue modificar um gatilho que não o executa.

Referências oficiais:
- https://docs.cloud.google.com/run/docs/configuring/services/automatic-base-image-updates
- https://docs.cloud.google.com/sdk/gcloud/reference/run/services/replace
- https://docs.cloud.google.com/build/docs/automating-builds/create-manage-triggers

## Hotfix 2 — inicialização do interpretador (09/12/2026)

O build 34918b98-0a1c-485e-9048-6aeb657d9ca4 executou a etapa `Deploy-YAML-hotfix`, mas falhou antes de iniciar o script: `exec: "python3": executable file not found in $PATH`.

A etapa agora inicia `/bin/bash` e chama `scripts/run-deploy-cloud-run.sh`. O launcher consulta a raiz do SDK, procura o interpretador Python incorporado nos caminhos documentados pelo Google e só usa `python3` do PATH como alternativa. Se nenhum interpretador estiver disponível, encerra sem alterar o serviço. Não instala pacotes nem modifica o Dockerfile da aplicação. O script de migração, a validação dry-run e a exportação permanecem inalterados.

Referência: https://github.com/GoogleCloudPlatform/cloud-sdk-docker/blob/master/docs/user_guide.md

Testes locais: 5 testes do launcher (incluindo ausência de Python no PATH, fallback e falha segura), 6 testes de implantação simulada, 5 testes da exportação, sintaxe Bash e integridade do ZIP. O contêiner do Cloud SDK e o deploy real não foram executados neste ambiente; não há Docker ou gcloud local. A configuração do gatilho já está correta e deve ser mantida. Na próxima execução, procurar `HOTFIX CLOUD RUN: interpretador Python localizado.` e os registros de validação e implantação.

## Hotfix V3 — 09/12/2026

Log V2: Python 3.14.10 iniciou, seguido de erro genérico antes de consultar o serviço. A provável falha era o carregamento do PyYAML; a exceção original foi ocultada e não pode ser confirmada retrospectivamente.

V3 usa exclusivamente a biblioteca padrão do Python, invocada com `-I -S`, e o token da conta de serviço do Cloud Build via `gcloud auth print-access-token`. Consulta e substitui o serviço existente pela API REST v1 regional, mantendo o resourceVersion para proteção contra concorrência. Remove as referências legadas à origem, à imagem base e o comando de inicialização legado; mantém os parâmetros operacionais, variáveis, referências a segredos e tráfego. Remove campos de resposta gerados pelo servidor. Executa PUT com `dryRun=all` antes do PUT efetivo e aguarda a revisão Ready, verificando geração e imagem. Não registra tokens ou respostas integrais; falhas retornam etapa, categoria e HTTP/status canônico quando disponível. Nenhum arquivo de configuração com segredos é gravado em disco pelo script.

Referências oficiais:
- https://docs.cloud.google.com/run/docs/reference/rest/v1/namespaces.services/get
- https://docs.cloud.google.com/run/docs/reference/rest/v1/namespaces.services/replaceService
- https://docs.cloud.google.com/run/docs/configuring/services/automatic-base-image-updates

Testes locais: 12 do deploy com Python isolado, 5 do launcher, 5 da exportação; 22 aprovados. Bash syntax check aprovado. API, autenticação, concorrência e prontidão testadas com mocks, sem acesso ao projeto real. Build Docker completo e deploy V3 não executados localmente. O gatilho deve continuar apontando para o cloudbuild.yaml da raiz, sem alterações adicionais.
