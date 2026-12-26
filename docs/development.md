# Desenvolvimento

## Preparar o ambiente

Use uma versão do Node.js suportada pelas dependências. Na linha 20, o mínimo para os quatro apps é 20.19.4. Os scripts de teste que usam execução nativa de TypeScript podem ser executados com Node.js 24. O Dockerfile atual usa `node:20`.

Para baixar o Chrome for Testing na instalação do workspace, mantenha `tar.exe` no PATH do Windows ou `unzip` no PATH do Linux/macOS. O Dockerfile já fornece `unzip`. [Instalador do browser](ci.md#revisão-de-dependências-e-política-do-mantenedor)

- Use a versão de pnpm fixada no [manifesto da raiz](../package.json). Com Corepack disponível, execute `corepack enable pnpm` e confira com `pnpm --version`. Em ambientes que provisionam o CLI diretamente, instale a mesma versão indicada em `packageManager`.
- Execute `pnpm install --frozen-lockfile` na raiz. As quatro aplicações compartilham `pnpm-lock.yaml`. Na primeira instalação em um checkout vindo do npm, remova os diretórios `node_modules` antigos da raiz e dos quatro apps, ou use um checkout limpo.
- Use `pnpm --filter "./apps/<app>" run <script>` para scripts e `pnpm --filter "./apps/<app>" exec <binário>` para ferramentas instaladas. Em CI, execute a instalação congelada com a mesma versão do pnpm. Vincule o cache do store pnpm ao lockfile. O perfil Android do EAS usa a mesma versão do CLI. [Configuração do EAS](../apps/mobile/eas.json)
- Para rodar a API no host, prepare um PostgreSQL de desenvolvimento. Configure `DATABASE_URL`, `JWT_SECRET`, `SWAGGER_USER`, `SWAGGER_PASSWORD` e `PORT=4495` no `.env` da raiz ou no ambiente do processo. O Vite usa essa porta como destino do proxy. O [`.env.example`](../.env.example) documenta configurações adicionais. Use credenciais locais e configure integrações externas apenas para os fluxos que precisam delas.
- A API também abre a conexão do [adapter PostgreSQL do VRMaster](../apps/api/src/db/pg/pg.service.ts) ao iniciar. Configure `PG_DATABASE_HOST`, `PG_DATABASE_PORT`, `PG_DATABASE_DATABASE`, `PG_DATABASE_USER` e `PG_DATABASE_PASSWORD` para um banco de teste acessível. O bootstrap padrão pode executar DDL no schema `pdtconnect` nessa conexão. Para rodar sem esse bootstrap em ambiente isolado, use `PDTCONNECT_BOOTSTRAP=false`. Ao restaurar uma cópia para desenvolvimento, revise jobs e scripts agendados antes de iniciar. [Bootstrap](../apps/api/src/db/pg/pdtconnect.bootstrap.service.ts)
- Com o bootstrap desativado, prepare as tabelas de recibos de rateio no schema auxiliar da integração antes de testar a [sincronização Sankhya](api/cost-center-imports.md#preparação-e-compatibilidade) ou a [inclusão manual pela Web](api/cost-center-types.md#preparação-e-compatibilidade).
- Após instalar ou atualizar o código, confira o destino local de `DATABASE_URL`, execute `pnpm run db:migrate:api` na raiz e então `pnpm run dev:api`. A geração do Prisma Client durante a instalação e o build não aplica migrations.
- Para popular um banco local novo, configure `ADMIN_PASSWORD` no ambiente e execute `pnpm exec prisma db seed` em `apps/api` após as migrations.
- Inicie a Web em outro terminal com `pnpm run dev:web`. Para aparelhos, consulte [PDT Mobile](../apps/mobile/README.md) e [PDT Display](../apps/pdt-display/README.md) para configuração de rede, SDK e execução.

## Builds Android

No Windows, o workspace usa um store virtual curto e o prebuild Expo centraliza os intermediários CMake em cada projeto Android. Os arquivos `metro.config.js` dos dois apps incluem esse store entre as pastas observadas pelo Metro. Para atualizar um projeto nativo já gerado, execute `pnpm --filter "./apps/<app>" exec expo prebuild --platform android --no-install` para o app afetado. Em um mesmo checkout, execute os builds Gradle do Mobile e do Display em sequência, pois os projetos incluídos podem compartilhar arquivos intermediários. Para builds paralelos, use checkouts separados.

Ao reutilizar um projeto Android gerado com a instalação anterior, arquive ou descarte seus intermediários `build/` e `.cxx/` antes de recompilar. Eles podem guardar caminhos absolutos para a antiga instalação. Preserve as configurações nativas e os arquivos de assinatura locais. Ao atualizar o Expo, revise os `packageExtensions` e o override de ícones no [workspace](../pnpm-workspace.yaml).

## Docker Compose

A imagem usa o lockfile da raiz e instala as dependências da API e da Web antes do build. A inicialização continua aplicando migrations e seed antes de iniciar a API.

O [Compose](../infra/docker/docker-compose.yml) usa o `.env` da raiz e conecta a API ao PostgreSQL do próprio Compose. Prepare o diretório persistente `storage/pdt-connect` e configure `BACKUP_KEY_HOST_PATH` com o caminho absoluto da chave fora do repositório. Em instalação existente, confira e migre os arquivos conforme os guias antes de trocar os mounts. [Armazenamento](operations/storage.md) · [Backup e restauração](operations/backup-restore.md)

Execute os scripts a partir da raiz. `pnpm run docker:up` sobe os serviços, `pnpm run docker:up:build` reconstrói a imagem ao subir e `pnpm run docker:down` para os serviços. O script `docker:down:volumes` também remove o volume de dados PostgreSQL do projeto Compose. Use-o somente para descartar uma instância de teste.

As versões do monorepo e os builds Android seguem o [guia de versionamento](operations/versioning.md). A publicação usa os [procedimentos existentes](catalog.md#operação-e-releases).

## Fluxo de mudança

1. Identifique a área dona e leia as instruções do app. Desenvolva diretamente na `main` e confira o estado do checkout antes de editar.
2. Siga os contratos e padrões locais. Ao mudar comportamento, cubra o risco específico com os testes do domínio e atualize o guia afetado. Registre em ADR as escolhas duradouras que precisam de contexto.
3. Revise o diff, incluindo lockfiles, migrations e artefatos gerados. Na entrega da mudança, descreva o efeito para os apps ou operação, as validações com resultado e os pré-requisitos ainda pendentes. Use o fluxo de release da área quando aplicável.

## Validação

Execute a partir da raiz e selecione os checks pelo impacto. Os manifestos dos apps listam suítes adicionais.

| Área | Comandos existentes |
| --- | --- |
| API | `pnpm run build:api` e `pnpm --filter "./apps/api" run test --runInBand`. Acrescente o filtro Jest do domínio para um teste focado. Para lint sem escrita, em `apps/api` use `pnpm exec eslint "{src,apps,libs,test}/**/*.ts"`. O script de lint da API usa `--fix`. |
| Web | `pnpm run build:web`, `pnpm run lint:web` e o `test:*` da feature em `apps/web`. Testes de browser podem exigir Chromium. |
| PDT Mobile | `pnpm run lint:mobile`, `pnpm --filter "./apps/mobile" run typecheck` e `pnpm --filter "./apps/mobile" run test`. Para mudanças no build Android, use `pnpm --filter "./apps/mobile" run test:android-build`. |
| PDT Display | `pnpm run pdt-display:typecheck` e `pnpm --filter "./apps/pdt-display" run test`. Para mudanças nos scripts de release, use `pnpm --filter "./apps/pdt-display" run test:android-release`. |
| Docker Compose | `docker compose --env-file .env -f infra/docker/docker-compose.yml config --quiet` com configuração local. |
| Documentação | Revise o diff e confira links e âncoras, comandos documentados e correspondência com o código e os guias existentes. |

Leia os pré-requisitos dos testes de integração antes de rodá-los. Use banco descartável para testes que escrevem dados ou aplicam migrations e revise a configuração das fontes externas. Validação de assinatura, upgrade e comportamento em aparelho segue o guia da release. Registre separadamente o que passou localmente e o que ainda depende de ambiente ou aparelho.

## Documentação viva

Guias, contratos Mobile e operação ficam em `docs/`. Para alterações em schemas, componentes ou controllers, siga as [fontes e comandos de geração](living-documentation.md). A ferramenta usa Node 24, bancos em memória e não carrega `.env`. Rode `pnpm docs:generate`, `pnpm docs:check` e `pnpm docs:test`; revise saídas junto aos metadados. Isso não substitui os checks do domínio.

Com `pnpm run dev:web`, abra `/docs` na URL local indicada pelo Vite. O [portal local](living-documentation.md#portal-local) também funciona sozinho com `pnpm docs:serve`.

## Contratos e jornada descartável

Execute `pnpm test:contracts` com Node 24 e Docker para validar os contratos HTTP. Execute `pnpm test:journey:dictionary` para validar os componentes Web do Dicionário com a API. Os comandos criam seu próprio PostgreSQL, aplicam migrations e encerram os recursos criados. [Contratos cobertos](api/README.md) · [Estratégia e limites](testing.md)

Para concorrência, recibos e estoque Mobile, use `pnpm test:mobile-sync:postgres`. A suíte cria seus bancos PDT/ERP e aplica o bootstrap real; não configure o antigo `PDT_AUDIT_PG_URL`. [Escopo](testing.md#transmissão-mobile-e-estoque)

## Validação canônica e CI

Use `pnpm validate` com o Node de `.node-version`. Para repetir uma capacidade, use `validate:foundation`, `validate:api`, `validate:web`, `validate:mobile`, `validate:display` ou `validate:integration`. O perfil `validate:node20-build` roda separadamente sob Node 20, preservando a compatibilidade de implantação. Consulte [pré-requisitos e política](ci.md).
