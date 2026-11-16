# Cadastro, pareamento e exclusão do PDT Display — 2026-11-16

Rodada a partir de `0522dbd` na `main`, com Node 24.13.0 e pnpm 10.34.9. O OpenAPI administrativo passou a abranger as oito operações do controller. A comparação da AST dos DTOs e do controller confirmou a equivalência das declarações após excluir os metadados Swagger. [Contrato](../api/display-admin.md) · [OpenAPI](../references/api/display-admin.openapi.json)

Os testes HTTP verificam os códigos de sucesso e as respostas de autenticação e validação das seis operações acrescentadas. Edições concorrentes disputam a mesma revisão e duas tentativas de vínculo disputam o mesmo código. Os testes validam o sucesso e o conflito contra os schemas exportados.

No PostgreSQL 16 descartável, um trigger interrompe o DELETE do cadastro após as exclusões dependentes. O HTTP retorna `500` e as linhas do cadastro, dispositivo, telemetria e associações coincidem com o estado anterior. Retirado o trigger, a credencial ainda aceita heartbeat. A exclusão pelo cliente HTTP Web devolve as contagens e preserva loja, playlist, mídia e lista de produtos. A credencial antiga recebe `401`. O mesmo identificador de instalação recebe um novo ID físico ao parear, sem telemetria herdada. [Ensaio](../../apps/api/test/display-admin.http.cjs)

| Verificação | Resultado local |
| --- | --- |
| Exportação e suítes HTTP focadas em administração, configuração e pareamento | 25 testes aprovados |
| `pnpm docs:generate` | 96 artefatos gerados e 121 resumos `ApiOperation` nas 364 rotas |
| `pnpm test:contracts` | Sete testes de exportação e 98 testes HTTP aprovados |
| `pnpm build:api`, lint dos arquivos alterados e `pnpm test:api --runInBand display-admin.controller display.service` | Build e lint aprovados. 32 testes aprovados em duas suítes |
| `pnpm validate:foundation` | 96 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build e 108 testes aprovados. Um aviso preexistente de dependência de `useCallback` |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados, incluindo abertura da operação DELETE por link direto |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados, incluindo a exclusão do portal e das referências do build do produto |

A evidência cobre API, persistência, clientes HTTP Web e Display e a referência interna no navegador. A homologação da aplicação Android em uma TV física segue a H-03. [Ações humanas](../human-actions.md#h-03)
