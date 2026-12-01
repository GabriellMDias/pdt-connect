# Contrato de clima do PDT Display — 2026-11-16

Rodada a partir de `33e25f7` na `main`, com Node 24.13.0 e pnpm 10.34.9. `GET /api/displays/weather` passa a fazer parte do OpenAPI do dispositivo. A documentação acompanha a localização autorizada, os horários da observação e os retornos de contingência do serviço atual. São 53 operações verificadas nos seis OpenAPI parciais. [Contrato](../api/display-weather.md)

Os seis cenários HTTP usam vínculo, Prisma, parâmetros e Axios reais, com PostgreSQL 16 descartável e provedor em loopback. O cliente da TV recebe uma observação, troca de cidade e valida a elegibilidade do cache local. O teste também confirma o bloqueio após revogação, a ausência da chave e do detalhe interno do provedor no HTTP e os limites inclusivos do cache. Uma conexão que fica sem resposta exercita o timeout real do cliente HTTP.

| Verificação | Resultado local |
| --- | --- |
| Testes focais de clima e OpenAPI do dispositivo | Oito testes aprovados, sem skips |
| `pnpm test:contracts` | Seis testes de exportação OpenAPI e 91 testes HTTP aprovados, sem skips |
| `pnpm docs:generate` | 95 artefatos gerados, com 113 resumos `ApiOperation` nas 364 rotas declaradas |
| `pnpm build:api`, lint dos arquivos alterados e `pnpm test:api --runInBand display-weather` | Build e lint aprovados. 14 testes de clima aprovados em duas suítes |
| `pnpm validate:foundation` | Aprovado em 54 segundos, com referências, links, 11 testes de documentação e sete de política |
| `pnpm validate:display` | Aprovado em 29 segundos, com typecheck, 106 testes do app, quatro de continuidade e três de release |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes de navegador aprovados, incluindo a navegação para a operação de clima |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados, incluindo isolamento do portal e das referências no build de produto |

A fixture testa o contrato de transporte, o parser e a função de validade do cache. SecureStore, apresentação na TV e disponibilidade do serviço meteorológico externo pertencem à homologação de aparelho e ambiente. [H-03](../human-actions.md#h-03)

A comparação da AST confirmou a preservação dos handlers, argumentos, rotas e guards. Os metadados Swagger acompanham o comportamento verificado nos testes.
