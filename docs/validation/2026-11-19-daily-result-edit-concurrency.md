# Concorrência nos ajustes manuais do Resultado Diário — 2026-11-19

Rodada sobre `86249eb` na `main`, com Node 24.13.0 e pnpm 10.34.9. O contrato exercita login, guard, controller, serviço e Prisma com PostgreSQL 16 descartável. [Contrato](../api/daily-result-edit-values.md#gravação-e-auditoria)

## Regressão

```powershell
pnpm --filter ./apps/api exec node --test test/daily-result-edit-values-openapi.test.cjs test/daily-result-edit-values.http.cjs
```

A fixture retém a primeira inserção de um centro sem resultado mensal. `pg_blocking_pids` confirma que a requisição está esperando antes de enviar o segundo PUT. A fixture aguarda os dois bloqueios, exercita uma escrita para outra loja e então libera as transações. Antes da correção, os dois PUTs responderam `200` e criaram duas linhas para o mesmo centro, loja e competência.

O serviço passa a adquirir um bloqueio transacional por loja e mês normalizado antes de consultar `MonthlyResult`. Com `Read Committed`, a leitura feita após a aquisição vê os valores confirmados pela transação anterior. A regressão confere a criação de uma única linha, o campo repetido em `skippedChanges` e a trilha de `recCom` de `null` para `6,25` e de `6,25` para `12,50`, sempre vinculada à mesma linha. [Teste HTTP](../../apps/api/test/daily-result-edit-values.http.cjs)

## Validação local

| Verificação | Resultado |
| --- | --- |
| Contratos focais | Nove testes aprovados, incluindo sete cenários HTTP, o agrupador e o teste OpenAPI |
| `pnpm test:contracts` | 27 testes OpenAPI e 277 testes HTTP aprovados, sem skips |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes com 879 testes e seis testes do gerador Prisma aprovados |
| Lint focal do serviço e sintaxe do teste HTTP | Aprovados |
| `pnpm docs:generate` e `pnpm validate:foundation` | 116 artefatos, links, 11 testes de documentação e sete de política aprovados |

O lint geral manteve 27 avisos fora do serviço alterado. Os logs locais ficam em `.temp/pdt-connect-local`, ignorada pelo Git.

## Escopo

A prova cobre concorrência entre PUTs de ajuste manual e o isolamento entre lojas. A coordenação com outras operações que escrevem em `MonthlyResult` segue no plano. [Próximos incrementos](../implementation-plan.md#próximos-incrementos-de-documentação)
