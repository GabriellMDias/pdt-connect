# Detalhamento do Resultado Diário — 2026-11-19

Rodada sobre `a37617e` na `main`, com Node 24.13.0 e pnpm 10.34.9. O ensaio usa login, guards, controller, serviço, Prisma e PostgreSQL 16. A consulta contábil usa uma base ERP separada e sintética com papel de leitura. O provedor da apuração operacional retorna valores controlados pela fixture. [Contrato](../api/result-line-details.md)

## Evidência

1. As duas rotas exigem JWT e `dre:consultar`. Linha desconhecida, inativa ou com detalhe desabilitado e filtro inválido recebem `400`.
2. A rota fixa de receita bruta e o caminho com `lineId` normalizado devolvem o mesmo detalhe. O teste combina parâmetros legados e atuais e preserva o dia informado em data ISO com fuso.
3. Duas lojas em duas competências mesclam fontes diferentes. O estorno tem precedência sobre valores gravados, e uma segunda loja usa a consolidação inferida. A prova verifica rateio entre lojas, filtro de centro, lançamento sem centro, termo subtrativo, exclusão de conta e origem, ordenação e totais.
4. A linha de despesa de pessoal usa os lançamentos contábeis numa competência estornada. O provedor operacional fica sem chamadas nesse cenário.
5. Trocar para termos de um grupo de conciliação e retirar a exclusão inclui uma conta no detalhe. Os valores mensais e registros de situação persistidos permanecem idênticos.
6. O papel ERP tem leitura ativa e ausência de privilégio de gravação. Revogar SELECT causa `500` para o detalhe contábil. A mesma linha em competência operacional continua disponível.

## Validação local

| Verificação | Resultado |
| --- | --- |
| OpenAPI e HTTP focais | Oito testes aprovados, incluindo seis cenários e o agrupador |
| Lint focal e `tsc --noEmit -p tsconfig.build.json` | Aprovados com os metadados finais |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes com 879 testes e seis testes do gerador Prisma aprovados |
| `pnpm --filter ./apps/api exec nest build` | Recompilação aprovada com os metadados finais |
| `pnpm --filter ./apps/api run test:dre` | 19 testes Jest e 12 de integração SQL aprovados |
| `pnpm docs:generate` e `pnpm validate:foundation` | 115 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm test:contracts` | 26 testes OpenAPI e 268 HTTP aprovados, sem skips |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados. Portal com 26 contratos e 163 operações |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados. O build padrão exclui o portal e as referências |

A primeira exportação omitiu o schema de sucesso porque a declaração no controller foi sobrescrita pela resposta padrão do Swagger. A declaração por rota corrigiu a referência e a repetição aprovou os schemas e as respostas reais.

O lint geral manteve 27 avisos fora dos arquivos alterados. Os logs locais ficam em `.temp/pdt-connect-local`, ignorada pelo Git.

## Limites

A verificação cobre o roteamento para o cálculo operacional e usa valores sintéticos nessa fronteira. SQL, vínculos DRE, filtros e rateios contábeis são executados no PostgreSQL descartável. As fontes operacionais completas e a interação do modal do produto têm escopo próprio. [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)
