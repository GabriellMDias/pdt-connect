# Corte do histórico de embalagem do Resultado Diário — 2026-11-19

Rodada sobre `d06b574` na `main`, com Node 24.13.0 e pnpm 10.34.9. A correção usa o início da competência em UTC na comparação com `MonthlyResult.date`, como na gravação do fechamento e dos ajustes mensais. O limite estrito exclui todo registro do mês final da projeção parcial. [Contrato](../api/dre-results.md#cálculo-operacional) · [Diagnóstico original](2026-11-19-dre-results.md#limite-de-fuso-horário)

## Regressão

```powershell
pnpm --filter ./apps/api exec node --test test/dre-results-openapi.test.cjs test/dre-results.http.cjs
```

A fixture usa dois bancos PostgreSQL 16 descartáveis e o SQL real de apuração. Mantém uma competência estornada com valor zero de embalagem gravado em `2026-10-01T00:00:00Z` e um valor de `-31` em setembro. Com `TZ=America/Sao_Paulo`, a primeira execução antes da correção devolveu `-6` de embalagem no centro `10` para a consulta operacional e `-37` para a consulta unificada. O corte local às `03:00Z` incluía o valor de outubro no histórico. Os dois casos falharam e a verificação em UTC passou.

Após a correção, as consultas devolveram `-10` e `-41`, respectivamente, nos dois fusos. O cenário de mês completo conferiu o custo a partir dos lançamentos do ERP.

## Validação local

| Verificação | Resultado |
| --- | --- |
| Contratos focais | Nove testes aprovados, incluindo sete cenários HTTP, o agrupador e o teste OpenAPI |
| `pnpm test:contracts` | 27 testes OpenAPI e 276 testes HTTP aprovados, sem skips |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes com 879 testes e seis testes do gerador Prisma aprovados |
| `pnpm --filter ./apps/api run test:dre` | 19 testes Jest e 12 testes de integração SQL aprovados |
| Lint focal do serviço | Aprovado com `--max-warnings=0` |
| `pnpm docs:generate` e `pnpm validate:foundation` | 116 artefatos, links, 11 testes de documentação e sete de política aprovados |

O lint geral manteve 27 avisos fora do serviço alterado. Os logs locais ficam em `.temp/pdt-connect-local`, ignorada pelo Git.

## Escopo

A mudança corrige a seleção da data de referência da embalagem. A verificação usa dados sintéticos, lê os resultados preservados após o estorno e valida as respostas com o OpenAPI existente. [Teste HTTP](../../apps/api/test/dre-results.http.cjs)
