# Seções compartilhadas de menu

O [controller](../../apps/api/src/launcher-menu/launcher-menu.controller.ts) e o [serviço](../../apps/api/src/launcher-menu/launcher-menu.service.ts) mantêm agrupamentos reutilizados pelos lançadores de relatórios e dashboards. O catálogo é global. Uma seção organiza destinos; ela não publica conteúdo nem concede permissão para executar um relatório/dashboard. [OpenAPI parcial](../references/api/launcher-menu.openapi.json) · [Dicionário da tabela](../references/database/dashboards.md#publiclaunchermenusection)

## Acesso e operações

Todas as rotas exigem JWT de usuário ativo. O guard verifica identidade antes dos pipes e da persistência. As permissões de manutenção são alternativas: basta uma concessão ativa de `reports:manter` ou `dashboards:manter`. O guard atual considera também concessões vinculadas a uma loja, sem restringir a escrita global. Admin `id=0` mantém o bypass existente. Não trate a seção como uma autorização por loja.

| Método e rota sob `/api` | Entrada e resultado |
| --- | --- |
| `GET /launcher-menu/sections` | Sem permissão adicional de consulta; retorna todas as seções ordenadas por `sortOrder`, depois `label` |
| `POST /launcher-menu/sections` | Manutenção; cria UUID e chave `menu-section:UUID`, retorna o registro com `201` |
| `PATCH /launcher-menu/sections/:id` | Manutenção; UUID válido e registro existente, atualização parcial com `200` |
| `DELETE /launcher-menu/sections/:id` | Manutenção; UUID válido e seção sem vínculos, retorna `{ id, deleted: true }` com `200` |

A resposta de registro contém `id`, `key`, `parentMenuKey`, `label`, `iconKey`, `sortOrder`, `createdAt` e `updatedAt`. Instantes são serializados em ISO. Não há paginação, projeção por loja ou filtro de visibilidade de lançadores na listagem.

## Entrada e hierarquia

| Campo | Criação | PATCH atual |
| --- | --- | --- |
| `label` | String não vazia, até 160 caracteres antes do trim; o serviço remove espaços das pontas e recusa resultado vazio | Ausente ou `null` preserva; texto válido substitui; só espaços retorna `400` |
| `parentMenuKey` | Opcional, string até 100 caracteres; ausente, `null` ou vazia escolhe a raiz | Ausente preserva; `null` ou vazia move para a raiz |
| `iconKey` | Obrigatório, catálogo de seis ícones | Ausente preserva; `null` passa pelo DTO parcial e falha com `500` na persistência |
| `sortOrder` | Inteiro de -10000 a 10000; string numérica/fração é recusada | Ausente preserva; `null` passa pelo DTO parcial e falha com `500` na persistência |

O catálogo de ícones e os destinos estáticos vêm de [report-launcher.constants.ts](../../apps/api/src/report-builder/report-launcher.constants.ts). Um pai não vazio deve ser destino estático ou chave de seção existente. A edição percorre a cadeia do novo pai e recusa a própria seção, um descendente ou um ciclo preexistente alcançado nessa cadeia. Falhas retornam `400` sem gravar a mudança.

O pipe global descarta campos extras. `id` e `key` enviados na criação não substituem os valores gerados; o PATCH não altera essas identidades. Não há unicidade de rótulo. `parentMenuKey` é uma referência lógica textual, sem FK ou enum de destinos. O dicionário registra essa diferença entre a regra do serviço e o contrato físico; dados legados com pai órfão, ícone fora do catálogo ou ordem fora do intervalo ainda podem ser listados.

## Exclusão e falhas

Antes de excluir, o serviço conta seções filhas, `ReportLauncher` e `DashboardLauncher` cujo `parentMenuKey` coincide com a chave da seção. Qualquer vínculo retorna `409`, inclusive lançador desabilitado. Mova ou remova esses itens antes de excluir; a operação não os remove em cascata. Seção inexistente retorna `404`; UUID inválido retorna `400`. JWT ausente/inválido ou usuário desativado recebe `401`; manutenção sem concessão ativa recebe `403`.

As contagens e o `delete` não estão em uma transação e não há FK de pai. O ensaio comprova bloqueio no fluxo sequencial; não garante integridade sob gravações concorrentes. Endurecer nulls, coordenar essas operações ou mudar escopo de acesso exige mudança própria com análise dos consumidores.

## Consumo Web e verificação

O [cliente compartilhado](../../apps/web/src/features/launchers/menu-sections-api.ts) faz as quatro operações com JWT. O [hook de destinos](../../apps/web/src/features/launchers/useLauncherDestinations.ts) carrega seções, recompõe destinos e recarrega no evento `launcher-menu-sections:changed`. O [montador de destinos](../../apps/web/src/features/report-builder/launcher-menu.ts) combina raízes estáticas e seções dinâmicas e omite caminhos inválidos/cíclicos. A visibilidade e a execução de cada lançador mantêm os guards e permissões do seu domínio. [Relatórios](../features/report-builder.md) · [Dashboards](../features/dashboard-builder.md)

`pnpm test:contracts` descobre o teste HTTP e a exportação OpenAPI desta área. Sete cenários usam login, guards, DTOs, serviço, Prisma e PostgreSQL 16 reais, com usuários e dados sintéticos. Verificam identidade, permissões alternativas/ativas, alcance global, criação/ordenação, limites, atualização parcial/nulls, ciclos/legado e bloqueio por filhos/ambos os lançadores. Os corpos de resposta são validados contra a exportação. A geração OpenAPI não abre conexões nem executa providers. A prova não executa relatórios/dashboards nem substitui a jornada Web ou um ensaio de concorrência. [Evidência](../validation/2026-11-18-launcher-menu.md)
