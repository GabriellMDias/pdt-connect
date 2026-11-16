# Contrato do cadastro de centros de custo — 2026-11-16

Rodada a partir de `9ae068c`, diretamente na `main`. O contrato cobre as cinco operações locais de `CostCentersController` e deriva dos metadados Swagger do controller, DTOs e entidades. A resposta do PATCH foi documentada como `200`; o estado anulável de `activeStatus` foi refletido no schema. O exportador usa o contexto de reflexão existente e mantém somente os caminhos e modelos deste CRUD.

| Verificação | Resultado local |
| --- | --- |
| `pnpm validate:api` | Aprovada em 388 segundos, com build, lint, 127 suítes e 879 testes unitários e seis testes do generator |
| `pnpm test:contracts` | Cinco testes de exportação OpenAPI e 65 testes HTTP aprovados |
| `pnpm validate:foundation` | Aprovada em 34 segundos, com 94 artefatos, links, 11 testes de documentação e sete de política |
| `pnpm validate:web` | Aprovada em 142 segundos, com lint, build, tipos dos exemplos e 108 testes locais |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados, incluindo a consulta das cinco operações de centros de custo |

A suíte nova executa oito cenários HTTP com JWT, controller, serviço, Prisma, filtro de exceções e PostgreSQL 16 reais. Ela cobre dois operadores, sessão desativada, campos extras, DTOs, nulls legados, conflitos concorrentes, mudança de chave, cascata e exclusão recusada por FK. ERP e notificações têm adapters bloqueados nessa fixture. O teste de exportação também comprova a geração determinística sem conexões.

O ensaio confirmou as conversões atuais dos IDs fracionários e os erros de persistência para `id: null` e `description: null` no PATCH. Essas condições e o alcance global do JWT estão registrados no [guia do contrato](../api/cost-centers.md). A revisão dessa política continua no plano como mudança própria.

Os avisos preexistentes de lint da API/Web e de tamanho de chunks Vite continuam identificados. A execução é local, com dados sintéticos e os bancos descartáveis da suíte. Tipos de rateio, importações ERP e fluxos administrativos completos têm suas validações próprias.

[Plano](../implementation-plan.md) · [Fontes e geração](../living-documentation.md) · [Validação reproduzível](../testing.md)
