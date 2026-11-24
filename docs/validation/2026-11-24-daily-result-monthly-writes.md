# Escritas concorrentes do Resultado Diário — 2026-11-24

Rodada sobre `46885f2` na `main`. A fixture usa os controllers, JWT, permissões, serviços e Prisma do PDT com PostgreSQL 16 descartável. A checagem fiscal e o SQL contábil consultam um segundo banco sintético. Os valores operacionais da prévia vêm da fixture. [Contrato](../api/daily-result-consolidation.md#escritas-concorrentes)

## Regressão

```powershell
pnpm --filter ./apps/api exec node --test test/daily-result-consolidation.http.cjs test/daily-result-edit-values.http.cjs
```

Um gatilho e um bloqueio de sessão suspendem a primeira gravação. O ensaio verifica `pg_blocking_pids` antes de iniciar a segunda requisição e libera as duas após observar a espera. No código anterior, ajuste manual e confirmação chegaram a gravar três linhas para dois centros. Dois estornos concorrentes também sobrescreveram a nota e o horário do primeiro.

1. O ajuste iniciado antes da confirmação cria a linha. A confirmação atualiza essa mesma linha com o valor recalculado e cria a do outro centro. A auditoria mantém a referência para a linha do ajuste.
2. Dois estornos da mesma consolidação retornam o primeiro recibo, preservam sua observação e mantêm as linhas mensais.
3. O estorno que aguarda a reconsolidação lê a nova situação após a gravação, estorna esse fechamento e mantém suas linhas.
4. Duas confirmações para a mesma competência geram uma única consolidação e o `400` já previsto para uma competência fechada.

A transação usa `Read Committed` para que a leitura após a obtenção do bloqueio veja o estado confirmado pelo escritor anterior. A chave preserva a usada pelos ajustes manuais. A política de repetição após falha transacional e o CRUD legado de valores mensais seguem como pontos de evolução. [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)

## Validação local

| Verificação | Resultado |
| --- | --- |
| Contratos focais de ajuste e fechamento | 18 testes aprovados, incluindo os quatro novos cenários concorrentes |
| `pnpm test:contracts` e repetição com `pnpm --filter ./apps/api run test:e2e` | 27 testes OpenAPI aprovados na primeira execução e 281 testes HTTP aprovados na repetição, sem skips |
| `pnpm validate:api` | Build, 127 suítes com 879 testes e seis testes do gerador Prisma aprovados. Lint com 27 avisos existentes |
| `pnpm --filter ./apps/api run test:dre` | 19 testes Jest e 12 testes de integração SQL aprovados |
| `pnpm test:journey:daily-result` | Checagem fiscal, confirmação, recarga e estorno com valores preservados aprovados no navegador |
| Lint focal dos serviços e sintaxe dos testes HTTP | Aprovados |
| `pnpm docs:generate` e `pnpm validate:foundation` | 116 artefatos, links, 11 testes de documentação e sete de política aprovados |

Na primeira execução ampla, a base descartável do Comparativo de Vendas excedeu o prazo de inicialização. Os cenários do Resultado Diário passaram. A repetição completa da suíte HTTP aprovou o comparativo e os demais domínios.
