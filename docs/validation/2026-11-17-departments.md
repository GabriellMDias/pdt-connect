# Cadastro e importação de departamentos — 2026-11-17

Rodada a partir de `5dba857` na `main`, com Node 24.13.0 e pnpm 10.34.9. As seis operações do controller passam a ter OpenAPI gerado. Excluídos os decorators Swagger, a comparação da AST confirmou as mesmas declarações do controller, DTO e entidades de resposta da base. O contrato registra JWT global no cadastro, importação sem guard, status efetivos, campos inteiros e os efeitos de persistência. [Guia](../api/departments.md)

O ensaio aplica as migrations do PDT e cria outra base PostgreSQL 16 com uma hierarquia mercadológica mínima. JWT, controller, serviço, Prisma e SQL são reais. A role ERP possui somente leitura.

Os dez cenários HTTP verificam validação e coerção, FK, campos nulos, duplicidade de hierarquia, importação por ID, níveis 1 e 2, centro herdado do pai, ausência de vínculo convertida para zero e preservação de linhas ausentes na origem. Um trigger sintético interrompe o lote após um upsert confirmado. A retirada da causa permite completar o lote. A prova também confirma que IDs explícitos preservam a sequência e que uma criação automática com ID já importado recebe `409`.

| Verificação | Resultado local |
| --- | --- |
| HTTP focal de departamentos | Dez cenários e o teste principal aprovados |
| Exportação OpenAPI focal | Um teste aprovado |
| `pnpm docs:generate` | 99 artefatos gerados e 132 resumos `ApiOperation` no inventário de 364 rotas |
| `pnpm test:contracts` | Dez testes de exportação e 138 testes HTTP aprovados |
| `pnpm build:api` e lint dos arquivos TypeScript alterados | Aprovados |
| `pnpm validate:foundation` | 99 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build e 108 testes aprovados. Aviso preexistente de dependência de `useCallback` |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes de navegador aprovados, incluindo abertura da importação pelo link direto |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes de isolamento do build aprovados |

A primeira execução apontou um fechamento duplicado no novo arquivo HTTP e a diferença entre a representação de limite exclusivo do OpenAPI 3.0 e a do JSON Schema usado pelo Ajv. Ambos foram corrigidos no teste. A expectativa de schema para null também foi alinhada ao formato declarado. O cenário HTTP registra o `500` da persistência nesses casos.

A prova cobre HTTP e os bancos sintéticos. O consumidor visual da Curva ABC e o volume do ERP instalado têm seus ensaios próprios. A H-05 acompanha a política das importações legadas. [Ações humanas](../human-actions.md#h-05)
