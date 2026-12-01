# Executor SQL Sankhya — 2026-11-17

Rodada a partir de `54e9fb0` na `main`, com Node 24.13.0 e pnpm 10.34.9. A rota existente ganha OpenAPI gerado para entrada, resultado dinâmico e erros. Excluídos os decorators Swagger, a comparação da AST confirmou as mesmas declarações do controller e do DTO da base. O guia registra o alcance atual e a H-07 acompanha a revisão de acesso. [Contrato](../api/sankhya-query.md)

O ensaio usa as migrations do PDT, parâmetros persistidos e `ParametersService`, controller e adapter Sankhya reais. O servidor do provedor responde em loopback com conteúdo sintético. Sua fixture foi extraída do ensaio de importações de centros de custo, que continua exercitando os efeitos nos dois bancos.

Os nove cenários verificam validação anterior ao login, chamadas sem JWT, passagem literal de SQL, precedência do cookie, fallback da sessão pelo body, conversões numéricas e de datas, valores nulos, parâmetros ausentes, falhas de login/consulta, burst limit e logout interrompido. O teste confirma a interpretação do status no body mesmo com HTTP 503 no provedor. Os comandos recebidos pelo provedor sintético são registrados sem execução.

| Verificação | Resultado local |
| --- | --- |
| OpenAPI e HTTP focados no executor e nas importações | 20 testes aprovados, incluindo os nove cenários do executor e oito de importação |
| `pnpm docs:generate` | 98 artefatos gerados e 126 resumos `ApiOperation` no inventário de 364 rotas |
| `pnpm test:contracts` | Nove testes de exportação e 127 testes HTTP aprovados |
| `pnpm build:api` e lint dos arquivos TypeScript alterados | Aprovados. Aviso preexistente de importação `Get` sem uso |
| `pnpm validate:foundation` | 98 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build e 108 testes aprovados. Aviso preexistente de dependência de `useCallback` |
| `test:documentation` e `test:documentation:build` no app Web | Cinco testes de navegador e três de isolamento do build aprovados |

A prova cobre o transporte e o mapper da integração sobre configuração sintética. As permissões do usuário Sankhya, o acesso pela infraestrutura e a versão do provedor instalado dependem de um ambiente representativo. [H-07](../human-actions.md#h-07)
