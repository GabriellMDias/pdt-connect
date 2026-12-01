# Consolidação do Resultado Diário — 2026-11-19

Rodada sobre `c97f1f0` na `main`, com Node 24.13.0 e pnpm 10.34.9. O ensaio usa login, guards, controllers, serviços de integração fiscal e consolidação, Prisma e PostgreSQL 16. Uma base ERP separada fornece integração e lançamentos sintéticos a uma role de leitura. A apuração operacional é representada por dois centros com valores definidos pela fixture. [Contrato](../api/daily-result-consolidation.md)

## Evidência

1. As quatro operações exigem autenticação e as concessões de consulta e confirmação permanecem distintas. Dados ou competências inválidas recebem `400`.
2. A situação explícita prevalece sobre a existência de valores mensais. Uma competência legada pode ser estornada, com preservação dos valores. Uma nova solicitação de estorno mantém data e observação gravadas.
3. A checagem fiscal distingue um dia ausente de um dia com registro fiscal nulo. Ambas as pendências impedem simulação e confirmação antes do cálculo operacional ou de qualquer gravação.
4. A simulação retorna `201` com `writesEnabled: false`. Normaliza competência e filtro. Uma linha bloqueada impede a confirmação, mesmo quando o filtro da solicitação contém apenas outra linha.
5. Um trigger sintético rejeita a gravação da situação após a criação dos valores. A falha reverte ambas. Com a confirmação refeita, uma exclusão contábil muda a prévia de 150 para 120. O valor anterior persiste durante o estorno. Após reconsolidar, as mesmas duas linhas passam a somar 120.

## Validação local

| Verificação | Resultado |
| --- | --- |
| OpenAPI e HTTP focais | Sete testes aprovados, incluindo cinco cenários HTTP e o agrupador |
| Lint dos seis arquivos TypeScript da API | Aprovado com zero avisos |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes com 879 testes e seis testes do gerador Prisma aprovados |
| `pnpm --filter ./apps/api run test:dre` | Cinco suítes Jest com 19 testes e 12 testes de integração SQL aprovados |
| `pnpm --filter ./apps/web run test:resultado-diario` | Tabela, formulário e seletor aprovados no navegador com dados sintéticos |
| `pnpm docs:generate` e `pnpm validate:foundation` | 113 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm test:contracts` | 24 testes OpenAPI e 254 HTTP aprovados, sem skips |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados. Portal com 24 contratos e 159 operações |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados. O build padrão exclui o portal e as referências |

O lint geral manteve 27 avisos fora dos arquivos alterados. Os logs locais ficam em `.temp/pdt-connect-local`, ignorada pelo Git.

## Limites

O ensaio cobre a sequência de consolidação, alteração de parâmetros, estorno e nova confirmação. Usa o SQL fiscal e contábil real com estrutura mínima e um provedor sintético de valores operacionais. A concorrência entre solicitações e as rotas de apuração e detalhe têm escopos próprios. [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)
