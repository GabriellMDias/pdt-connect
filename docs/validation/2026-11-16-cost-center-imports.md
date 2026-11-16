# Importações de centros de custo do VRMaster e do Sankhya — 2026-11-16

Rodada a partir de `b7340af` na `main`, com Node 24.13.0 e pnpm 10.34.9. O OpenAPI passa a reunir as 13 operações do controller de centros de custo. As três importações retornam `201` e a importação de tipos VRMaster retorna itens agrupados. Excluídos os decorators Swagger, a comparação da AST confirmou as mesmas declarações de rotas, guards, permissões e handlers da base. [Contrato](../api/cost-center-imports.md)

O ensaio usa as migrations do PDT, um segundo banco PostgreSQL 16 com as tabelas mínimas dos imports VRMaster e o adapter Sankhya real ligado a um servidor sintético em loopback. Permissões, JWT, SQL, Prisma e notificações internas são exercitados. A configuração do provedor e suas respostas são sintéticas. [Ensaio HTTP](../../apps/api/test/cost-center-import.http.cjs)

- O POST legado importa centros de nível 3 sem JWT. As outras duas rotas recusam acesso anônimo e permissão somente de consulta antes de gravar.
- A importação de tipos preserva flags e itens locais, atualiza percentuais e aceita campos nulos vindos do ERP. A falha induzida por uma loja inexistente deixa o cabeçalho e as gravações anteriores.
- O adapter Sankhya usa login, cookie de sessão, mapeamento de tipos e logout. A importação confirma a cópia do tipo de referência, a notificação e a associação local. A repetição após uma associação completa devolve lista vazia.
- A falha ao copiar itens deixa um cabeçalho ERP órfão. A repetição cria outro ID. Com o tipo de referência vazio, o `404` da associação local ocorre após o cabeçalho e a notificação terem sido gravados.

| Verificação | Resultado local |
| --- | --- |
| Exportação e ensaio HTTP focados em centros de custo | 10 testes aprovados, incluindo os oito cenários de importação |
| `pnpm docs:generate` | 96 artefatos gerados e 124 resumos `ApiOperation` no inventário de 364 rotas |
| `pnpm test:contracts` | Sete testes de exportação e 107 testes HTTP aprovados com o limite de paralelismo |
| `pnpm build:api` e lint dos arquivos TypeScript alterados | Aprovados |
| `pnpm validate:foundation` | 96 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `test:documentation` e `test:documentation:build` no app Web | Cinco testes de navegador e três testes de isolamento do build aprovados |

A comparação do JSON gerado confirmou equivalência das dez operações já exportadas e dos respectivos schemas com a revisão de partida.

A primeira execução focal recusou o identificador longo do banco descartável. A repetição criou o banco com um nome aceito pelo helper. Na primeira execução da suíte completa, o PostgreSQL descartável da sonda de saúde excedeu o prazo de inicialização. O runner HTTP passou a executar até quatro arquivos de teste em paralelo para limitar o pico de provisionamento.

A evidência cobre os fluxos nas fixtures. O alcance da rota sem JWT na infraestrutura real e os consumidores existentes seguem em revisão na H-05. [Ações humanas](../human-actions.md#h-05)
