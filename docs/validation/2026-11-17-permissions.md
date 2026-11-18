# Contrato de permissões de usuário — 2026-11-17

Rodada iniciada em 2026-11-17 e concluída em 2026-11-18, a partir de `7e9fbfb` na `main`, com Node 24.13.0 e pnpm 10.34.9. As três operações têm exportação OpenAPI sem conexões e prova HTTP com JWT, guards, serviço, Prisma e PostgreSQL 16 reais. O [guia canônico](../api/permissions.md) registra acesso, visão agrupada, escopos, lote transacional e limites do DTO parcial. Serviços, guards, validadores e fluxos dos clientes permanecem com o comportamento existente; o schema Swagger foi corrigido para o JSON e o status reais.

Os dez cenários HTTP usam migrations versionadas, role de runtime sem DDL e registros sintéticos. Verificam identidade ausente/inválida/inativa; catálogo ativo e grupos; leitura própria/administrativa; projeção global/lojas; negação de escrita; habilitação/repetição; revogação por escopo; entradas inválidas/FKs; PATCH parcial; rollback após a primeira inserção e retry. O helper não lê `.env`, não aceita URL externa e remove apenas o contêiner que criou.

O primeiro ensaio identificou que migrations já incluem permissões do produto: a asserção do catálogo foi ajustada para preservar esses defaults, conferir a ordenação e a presença/exclusão das permissões sintéticas. Não foram removidos registros para forçar a expectativa do teste.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| Exportação e HTTP focais de permissões | 12 testes aprovados: exportação, dez cenários e agrupador HTTP, sem skips |
| Lint focal dos arquivos TypeScript alterados | Aprovado sem avisos após remover dois imports já sem uso |
| `pnpm test:contracts` | 13 testes de exportação e 172 testes na suíte HTTP aprovados, sem skips |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes/879 testes unitários e seis testes do gerador Prisma aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos dos exemplos e 108 testes aprovados |
| `pnpm docs:generate` e `pnpm validate:foundation` | 102 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados, incluindo link direto para o PATCH, schema agrupado e índice com 13 contratos/92 operações |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados: referências fora do produto, imports internos bloqueados e modo de documentação restrito ao desenvolvimento local |

O ensaio inicial do portal ainda esperava 12 contratos/89 operações e buscava o schema interno dentro do painel da operação. As asserções foram atualizadas para o novo inventário e para abrir o painel de schemas existente, sem alterar o renderer. O lint geral da API mantém 27 avisos fora dos arquivos alterados; a Web mantém o aviso preexistente de dependência de `useCallback`, e o build mantém o aviso de tamanho de chunks Vite.

Links e `git diff --check` foram conferidos após finalizar os guias. Os únicos artefatos gerados alterados são a referência nova de permissões, seu inventário/DTOs/controller e os hashes correspondentes; o dicionário e o catálogo de componentes continuam sem mudanças.

## Limites

Concessão administrativa por loja não restringe a administração ao mesmo escopo; `useStorePermission` não é uma validação do serviço. `enable` ausente/null remove e `permissionsCode` ausente/null pode retornar `500`. A transação cobre um PATCH; a tela Web envia vários em paralelo. Esses comportamentos continuam registrados para mudança própria, sem endurecimento silencioso de acesso ou payloads. A [H-09](../human-actions.md#h-09) registra a decisão de alcance administrativo.

Não houve consulta a banco existente, ERP, aparelho ou ambiente de produção. Concorrência entre escritores, jornada Web e bootstrap Mobile não foram exercitados. A rodada não modifica bancos, migrations, seeds, dependências, CI ou implantação.
