# Apuração do Resultado Diário — 2026-11-19

Rodada sobre `db9e108` na `main`, com Node 24.13.0 e pnpm 10.34.9. O ensaio usa login, guards, controller, serviços, Prisma e SQL do VRMaster em dois bancos PostgreSQL 16 descartáveis. Os dados são sintéticos e a role da aplicação no ERP é somente leitura. [Contrato](../api/dre-results.md)

## Evidência

1. As três consultas exigem JWT e `dre:consultar`. A ausência de loja e os filtros inválidos recebem `400`. As respostas do ensaio são verificadas contra o OpenAPI extraído do controller.
2. A consulta operacional combina as cinco consultas do ERP. Confere devoluções, custo com consumo, impostos, embalagem, perdas com provisão e receitas comerciais por nota e verba. Também verifica a exclusão de loja, o limite de data, as projeções, o centro sem valores e o rateio do centro `0` antes do filtro.
3. No último dia do mês, a consulta operacional usa as embalagens lançadas e a estimativa integral de despesas de pessoal, RAT e operacionais.
4. Em duas lojas e duas competências, a consulta unificada combina fechamento explícito, cobertura operacional, estorno com valores preservados e fechamento inferido. O recorte parcial usa a data informada e restringe o período dos valores gravados.
5. A consulta direta de valores gravados inclui a competência estornada. As leituras preservam os resultados e as situações mensais persistidos.
6. Revogar SELECT de `venda` provoca `500` nas apurações dependentes do ERP. A consulta direta do PDT e o recorte unificado inteiramente consolidado continuam disponíveis.

## Validação local

| Verificação | Resultado |
| --- | --- |
| `pnpm test:contracts` | 27 testes OpenAPI e 275 testes HTTP aprovados, incluindo os seis novos cenários e o agrupador, sem skips |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes com 879 testes e seis testes do gerador Prisma aprovados |
| Lint focal do controller | Aprovado com `--max-warnings=0` |
| `pnpm --filter ./apps/api run test:dre` | 19 testes Jest e 12 testes de integração SQL aprovados |
| `pnpm docs:generate` e `pnpm validate:foundation` | 116 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados. A navegação abre a operação unificada e o catálogo lista 27 OpenAPI com 166 operações |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados, incluindo o isolamento das referências no build padrão |

O lint geral registrou 27 avisos fora do controller alterado. Os logs locais ficam em `.temp/pdt-connect-local`, ignorada pelo Git.

## Limite de fuso horário

A suíte fixa `TZ=UTC` para tornar os totais da fixture reproduzíveis. Em uma execução diagnóstica, substituir só `TZ` por `America/Sao_Paulo` no `withEnvironment` da [fixture HTTP](../../apps/api/test/dre-results.http.cjs) produziu duas divergências. No centro `10`, a embalagem mudou de `-10` para `-6` no recorte operacional de outubro e de `-41` para `-37` no total unificado de setembro a outubro.

O histórico de embalagem compara o timestamp gravado com o início local do mês. Em São Paulo, `2026-10-01T00:00:00Z` fica antes da meia-noite local de 1º de outubro. Na fixture, a busca passou a usar o valor zero da competência estornada de outubro no lugar dos `-31` de setembro. A alteração desta rodada cobre os contratos e registra a divergência para revisão em uma mudança própria. [Consulta de embalagem](../../apps/api/src/adm/dre/dre.service.ts#L321) · [Fuso da API no Compose](../../infra/docker/docker-compose.yml#L35)

## Limites

A prova usa a forma mínima das tabelas ERP necessárias ao agregado. Os endpoints operacionais individuais, o CRUD legado do DRE, a homologação com um VRMaster instalado e a interação da tela têm escopos próprios. [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)
