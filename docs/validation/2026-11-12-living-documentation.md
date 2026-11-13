# Validação da documentação viva — 2026-11-12

Entrega desenvolvida diretamente na `main`. Escopo: consolidação dos guias, fontes semânticas e referências de dados, UI e API. Nenhum deploy ou alteração de ambiente de produção.

| Verificação | Resultado local |
| --- | --- |
| `pnpm docs:generate` e `pnpm docs:check` | 88 artefatos gerados/verificados; links e âncoras locais válidos; completude de tabelas/colunas/enums e exports UI validada |
| `pnpm docs:test` | 9 testes aprovados, incluindo rejeição de lacunas, metadados obsoletos, exports divergentes e importação de providers reais |
| `pnpm docs:postgres16` | Estrutura equivalente ao PostgreSQL 16 descartável, incluindo colunas, chaves, constraints, índices e enums; contêiner removido ao terminar |
| `pnpm --filter ./apps/api run test:data-dictionary` | 67 testes Jest e 6 testes do generator aprovados |
| `pnpm run build:api` | Aprovado: Prisma generate e compilação NestJS |
| `pnpm run build:web` | Aprovado: TypeScript e Vite; permanece aviso de tamanho de chunks |
| `git diff --check` | Sem erros de whitespace nas alterações |

Ferramentas: Windows/PowerShell, Node 24.13.0, pnpm 10.34.9 e Docker com imagem PostgreSQL 16. A geração padrão usa PGlite e SQLite em memória, sem `.env`, AppModule ou rede. A comparação opcional usa exclusivamente o contêiner efêmero criado pelo próprio comando.

Cobertura: 76 tabelas/838 colunas da API; 4 tabelas/28 colunas auxiliares `pdtconnect`; 40 tabelas/449 colunas SQLite Mobile; 5 tabelas/47 colunas SQLite Display. Total: **125 tabelas e 1.362 colunas**, mais **45 enums PostgreSQL**. Inventário UI com **314 arquivos exportadores**, **78 fontes documentadas** e orientação de propriedade para as composições de feature. API com **63 controllers, 362 rotas declaradas e 196 classes DTO**.

Os 28 documentos anteriores foram consolidados em `docs`, preservando guias, contratos Mobile, auditorias e procedimentos. `guides` deixou de existir. Propostas/auditorias antigas estão identificadas em `history`; os guias atuais e as referências possuem entradas próprias no índice.

Não houve mudança de funcionalidades, regras, aparência, migrations de produto, dependências, workflows ou runtime de produção. Não foram exercitados aparelhos, assinatura/publicação de APK ou ambientes externos. O [plano](../implementation-plan.md) mantém os próximos incrementos: cobertura Swagger, exemplos UI, portal, CI e avaliações de contratos/unidades herdados. A documentação desta rodada está pronta localmente; a adoção completa das capacidades Orion continua em etapas posteriores.
