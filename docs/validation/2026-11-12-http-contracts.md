# Validação de contratos e jornada — 2026-11-12

Rodada desenvolvida diretamente na `main`, sobre a fundação de documentação do commit `795bb58`. Escopo: contrato do Dicionário, fixtures reproduzíveis e cenário integrado Web/API/PostgreSQL, sem alteração de comportamento de produto, migrations ou ambientes existentes.

| Verificação | Resultado |
| --- | --- |
| Suíte unitária antes da revisão | 880 aprovados, 21 ignorados e 12 falhas por providers ausentes em scaffolds `should be defined` |
| Suíte unitária após remover os scaffolds | 128 suítes aprovadas, 1 suíte ignorada; 880 testes aprovados e os mesmos 21 ignorados, 0 falhas |
| `pnpm test:contracts` | Exportação OpenAPI determinística e contratos HTTP reais aprovados, com schemas JSON Schema/Ajv |
| Contrato HTTP do Dicionário | 14 operações declaradas; entradas, respostas e erros. Cenários reais de JWT, permissões, filtros, FK composta, proteção de campo, curadoria, rollback SQL e retry |
| `pnpm test:journey:dictionary` | Componentes React/MUI e CSS reais: login via API, prévia sem escrita, importação, edição de rótulo e refresh preservando o ID/curadoria no banco |
| `pnpm run build:api` | Prisma generate e compilação NestJS aprovados |
| Instalação congelada offline | `pnpm install --frozen-lockfile --offline` aprovado, incluindo postinstall Prisma |
| ESLint dos fontes API alterados | Sem erros ou avisos nos controllers, DTOs, bootstrap e configuração compartilhada |
| `pnpm docs:generate`, `pnpm docs:check`, `pnpm docs:test` | Referências regeneradas, metadados, exports e navegação verificados |
| `pnpm docs:postgres16` | Paridade do catálogo físico aprovada após reutilizar a fixture comum |
| `git diff --check` | Sem erros de whitespace |

Os 12 scaffolds eram os pares controller/service de `departments`, `expenses`, `cost-centers`, `cost-center-comparative`, `config/stores` e `snk-api`. Cada arquivo tinha apenas uma expectativa `toBeDefined()`. Foram removidos após revisão de seu conteúdo; nenhum cenário de comportamento foi excluído ou convertido em skip. O E2E legado de Hello World e sua configuração foram substituídos por contratos que não iniciam AppModule nem acessam `.env`.

O runtime de produção conserva prefixo, pipes, serialização, autenticação, permissões, payloads e códigos HTTP. A configuração de transporte foi extraída para reuso no bootstrap e nos testes. Decorators Swagger acrescentam documentação; Ajv e ajv-formats são dependências apenas de desenvolvimento, promovidas de versões já presentes no lockfile. As seis linhas novas do lockfile são as referências diretas desses dois pacotes.

Cada execução persistente criou seu próprio PostgreSQL 16, aplicou migrations com Prisma e usou roles separadas para runtime e introspecção. As alterações físicas induzidas e a falha de constraint ocorreram exclusivamente nessas fixtures, removidas no encerramento. Não foi consultado o banco local existente nem o VRMaster.

Neste Windows, Chromium retornou timeout em conexão direta com um servidor de loopback que respondia por Node. A jornada usa encaminhamento das requisições via Node, com origem restrita à fixture e respostas reais do servidor. Também aguarda hit-testing para evitar cliques sobrepostos pelas notificações/transições existentes. O teste não certifica o transporte TCP direto do Chromium ou o shell global da Web.

Ferramentas: Node 24.13.0, pnpm 10.34.9, PostgreSQL 16, Jest, Node Test Runner, Ajv e Puppeteer existentes no workspace. Não houve deploy, merge, configuração de CI, portal, release Android ou homologação em aparelhos. A rodada está pronta localmente; a adaptação completa permanece incremental no [plano](../implementation-plan.md).

## Revalidação em 2026-11-13

Após retomar a rodada e iniciar o Docker local, `pnpm docs:check`, `pnpm test:contracts` e `pnpm test:journey:dictionary` passaram novamente. Foram verificados 89 artefatos de documentação, o contrato OpenAPI, os cenários HTTP e a jornada Web com banco descartável. Os contêineres das fixtures foram removidos no encerramento. Os resultados da suíte unitária completa, build e instalação congelada da tabela acima pertencem à execução anterior desta mesma rodada.
