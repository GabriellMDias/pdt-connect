# Entrega de conteúdo do PDT Display — 2026-11-16

Rodada sobre `7dea595`, diretamente na `main`. Acrescenta documentação e provas das três rotas de conteúdo existentes, incluindo JSON e arquivos. O OpenAPI parcial Display passou de quatro para sete operações; os quatro contratos parciais cobrem 33 operações. Serviços, guards, queries, validação de entrada, migrations, frameworks e comportamento de produto foram preservados. [Estratégia Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/architecture/testing-strategy.md)

| Cenário | Resultado observado |
| --- | --- |
| Identidade, parâmetros e fuso | Sem credencial/JWT de operador recusados; parâmetros de caminho inválidos retornam `400`; TV sem localização/fuso recebe `404`. A conexão ERP é read-only, sem INSERT ou CREATE. |
| API até o cache real | Playlists e itens ordenados, flags de atividade e preços decimais em texto chegam ao cliente real. A sincronização baixa arquivos reais, ativa programação/produtos e reabre o estado por arquivos/SQLite; imagem e preço Connect persistidos conferidos. |
| Revisões independentes | Preço alterado no ERP após invalidar o cache de snapshot exige manifesto completo mesmo sem mudar a revisão da programação. Omissão legada de `productsRevision` mantém o atalho; query de revisão inválida retorna manifesto completo. |
| Entrega e integridade da mídia | Bytes, MIME, nome UTF-8, cache e SHA-256 persistido conferidos. Range retorna `206` com bytes/Content-Range corretos; intervalo fora do arquivo retorna `416`. Associação inativa mantém o download; outra TV recebe `404`. Alteração do arquivo com o mesmo tamanho mantém o SHA anterior; ausência ou tamanho diferente recebe o erro específico `404`, sem divulgar o caminho físico. |
| Imagens e ETag | Cache local fornece bytes, tamanho, ETag e cache privado. Correspondência exata retorna `304`. Sem autenticação, outra TV, produto fora da listagem, associação/listagem inativa ou versão divergente são recusados antes de conceder acesso condicional. |
| Degradação do ERP | SELECT revogado no ERP sintético provoca manifesto com produtos indisponíveis. A sincronização ativa a nova revisão de programação e preserva os produtos ACTIVE anteriores. A concessão da fixture é restaurada em `finally`. |
| Publicação vazia | Remover associações e publicar nova revisão substitui a programação ACTIVE por lista vazia e bloqueia novos downloads da mídia. |
| Revogação | Unlink pela API recusa as três rotas com `401`, embora os arquivos ainda existam no servidor. |

A suíte tem oito cenários. [Suíte HTTP](../../apps/api/test/display-content.http.cjs)

## Infraestrutura e fontes

O teste aplica as migrations versionadas em PostgreSQL 16 descartável e cria outro banco no mesmo contêiner para o ERP sintético. A API usa a role de runtime sem DDL para o PDT e `pdt_catalog`, sem escrita/CREATE e com transações read-only, para o ERP. A [estrutura mínima de teste](../../apps/api/test/support/display-product-catalog.sql) também é usada pelos 31 testes existentes de consultas de produtos em PGlite; nenhum resultado de SQL é simulado.

Controllers, guard, serviços de conteúdo, snapshot e imagens, Prisma e os dois armazenamentos em disco são reais. O adapter HTTP externo falha explicitamente se chamado; a execução confirma zero chamadas, pois usa imagens sintéticas já em cache. Publicação/associações de conteúdo e alterações do ERP são preparadas pela fixture, não representam a jornada administrativa completa da Web.

`apps/pdt-display/test/support/content-fixture.cjs` passou a aceitar a API real em loopback, mantendo o servidor sintético padrão dos quatro cenários de continuidade. Rejeita destino remoto e URL com credenciais; não permite configurar respostas sintéticas quando ligada à API real. Adapters Expo usam arquivos temporários, SQLite e SHA locais, preservando a sincronização, ativação e leitura do app. Diretórios são conferidos antes da remoção; conexões, banco e arquivos são encerrados no cleanup.

O OpenAPI descreve estados completo/atual do manifesto, agendas, listas, preços anuláveis em texto e metadados de arquivos. Ajv valida as respostas JSON. Para binários, o teste compara os MIME declarados e os bytes/headers reais; `206`, `304` e `416` têm verificações de protocolo próprias. A exportação continua isolada de conexões/listeners. [Entidades](../../apps/api/src/display/entities/display-content.entity.ts) · [Teste da exportação](../../apps/api/test/display-device-openapi.test.cjs)

## Validação local

Com Node 24.13.0 e pnpm 10.34.9:

| Comando | Resultado |
| --- | --- |
| `pnpm docs:generate` | 92 artefatos gerados. |
| `pnpm validate:foundation` | Referências/links válidos, 11 testes de documentação e seis de política aprovados em 44 s. |
| `pnpm validate:integration` | Dez checks aprovados em 349 s; quatro testes de exportação e 56 testes HTTP, contando os agrupadores. |
| `pnpm validate:display` | Typecheck, 106 testes do app, quatro de continuidade e três dos scripts de release aprovados em 27 s. |
| `pnpm run build:api` | Aprovado. |
| `pnpm --filter ./apps/api exec eslint src/display/display-content.controller.ts src/display/entities/display-content.entity.ts` | Aprovado sem correções automáticas. |
| `pnpm --filter ./apps/api exec node --test test/display-device-openapi.test.cjs` | Exportação isolada e schemas aprovados. |
| `pnpm --filter ./apps/api exec node --test test/display-content.http.cjs` | Oito cenários aprovados; nove testes contando o agrupador. |
| `pnpm --filter ./apps/api run test --runInBand display-content.service display-product-snapshot.service display-media.storage display-product-image.storage` | 20 testes unitários em quatro arquivos aprovados. |
| `pnpm --filter ./apps/api run test:display-product-query` | 31 testes SQL aprovados após compartilhar a estrutura sintética. |

Na preparação, a fixture de upload precisou incluir o MIME exigido pelo armazenamento existente; o código do produto foi preservado. TTLs, limites e armazenamento do teste foram fixados para não depender dessas configurações da máquina.

A integração também aprovou os 24 cenários Mobile, recuperação de backup, upgrade desde `v1.1.2`, paridade PostgreSQL de 125 tabelas/1.362 colunas e navegador para Dicionário, exemplos UI, arquivos, backup e Report Builder. Nenhum teste de contrato/HTTP foi ignorado. As fixtures descartáveis foram encerradas.

A comparação semântica do OpenAPI com `7dea595` preservou as quatro operações anteriores, seus 24 schemas e as definições de autenticação. O diff maior do JSON inclui a reorganização feita pelo Swagger ao acrescentar os modelos de conteúdo.

## Limites e continuidade

O ensaio não chama Mobilesim nem valida disponibilidade do ERP real, reprodução/decoder, ciclo de vida Android ou toda publicação concorrente. A leitura do manifesto e os produtos usam revisões próprias e não são uma transação distribuída. A recuperação de STAGING/ACTIVE após falhas adicionais tem a [suíte de continuidade](../applications/display/content-continuity.md). A [H-03](../human-actions.md#h-03) registra a homologação de aparelho/integrações representativas.

O estado de produção, dependências e workflows não foram modificados. Não houve deploy. A execução remota permanece na [H-01](../human-actions.md#h-01). [Contrato canônico](../api/display-content.md) · [Plano](../implementation-plan.md)
