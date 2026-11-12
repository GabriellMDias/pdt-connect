# Desenvolvimento

## Preparar o ambiente

Use uma versão do Node.js suportada pelos lockfiles. Na linha 20, o mínimo para os quatro apps é 20.19.4. Os scripts de teste que usam execução nativa de TypeScript podem ser executados com Node.js 24. O Dockerfile atual usa `node:20`.

- Execute `npm run setup` na raiz para instalar os quatro apps. Para reproduzir o lockfile de um app, use `npm ci --prefix apps/<app>`, substituindo `<app>` por `api`, `web`, `mobile` ou `pdt-display`.
- Para rodar a API no host, prepare um PostgreSQL de desenvolvimento. Configure `DATABASE_URL`, `JWT_SECRET`, `SWAGGER_USER`, `SWAGGER_PASSWORD` e `PORT=4495` no `.env` da raiz ou no ambiente do processo. O Vite usa essa porta como destino do proxy. O [`.env.example`](../.env.example) documenta configurações adicionais. Use credenciais locais e configure integrações externas apenas para os fluxos que precisam delas.
- A API também abre a conexão do [adapter PostgreSQL do VRMaster](../apps/api/src/db/pg/pg.service.ts) ao iniciar. Configure `PG_DATABASE_HOST`, `PG_DATABASE_PORT`, `PG_DATABASE_DATABASE`, `PG_DATABASE_USER` e `PG_DATABASE_PASSWORD` para um banco de teste acessível. O bootstrap padrão pode executar DDL no schema `pdtconnect` nessa conexão. Para rodar sem esse bootstrap em ambiente isolado, use `PDTCONNECT_BOOTSTRAP=false`. Ao restaurar uma cópia para desenvolvimento, revise jobs e scripts agendados antes de iniciar. [Bootstrap](../apps/api/src/db/pg/pdtconnect.bootstrap.service.ts)
- Após instalar ou atualizar o código, confira o destino local de `DATABASE_URL`, execute `npm run db:migrate:api` na raiz e então `npm run dev:api`. A geração do Prisma Client durante a instalação e o build não aplica migrations.
- Para popular um banco local novo, configure `ADMIN_PASSWORD` no ambiente e execute `npx prisma db seed` em `apps/api` após as migrations.
- Inicie a Web em outro terminal com `npm run dev:web`. Para aparelhos, consulte [PDT Mobile](../apps/mobile/README.md) e [PDT Display](../apps/pdt-display/README.md) para configuração de rede, SDK e execução.

## Docker Compose

O [Compose](../infra/docker/docker-compose.yml) usa o `.env` da raiz e conecta a API ao PostgreSQL do próprio Compose. Prepare o diretório persistente `storage/pdt-connect` e configure `BACKUP_KEY_HOST_PATH` com o caminho absoluto da chave fora do repositório. Em instalação existente, confira e migre os arquivos conforme os guias antes de trocar os mounts. [Armazenamento](../guides/armazenamento-de-arquivos.md) · [Backup e restauração](../guides/backup-e-restauracao.md)

Execute os scripts a partir da raiz. `npm run docker:up` sobe os serviços, `npm run docker:up:build` reconstrói a imagem ao subir e `npm run docker:down` para os serviços. O script `docker:down:volumes` também remove o volume de dados PostgreSQL do projeto Compose. Use-o somente para descartar uma instância de teste.

As versões do monorepo e os builds Android seguem o [guia de versionamento](../guides/versionamento.md). A publicação usa os [procedimentos existentes](../guides/README.md#operação-e-releases).

## Fluxo de mudança

1. Identifique a área dona e leia as instruções do app. Abra a mudança em uma branch e confira o estado do checkout antes de editar.
2. Siga os contratos e padrões locais. Ao mudar comportamento, cubra o risco específico com os testes do domínio e atualize o guia afetado. Registre em ADR as escolhas duradouras que precisam de contexto.
3. Revise o diff, incluindo lockfiles, migrations e artefatos gerados. No PR, descreva o efeito para os apps ou operação, as validações com resultado e os pré-requisitos ainda pendentes. Use o fluxo de release da área quando aplicável.

## Validação

Execute a partir da raiz e selecione os checks pelo impacto. Os manifestos dos apps listam suítes adicionais.

| Área | Comandos existentes |
| --- | --- |
| API | `npm run build:api` e `npm --prefix apps/api test -- --runInBand`. Acrescente o filtro Jest do domínio para um teste focado. Para lint sem escrita, em `apps/api` use `npx --no-install eslint "{src,apps,libs,test}/**/*.ts"`. O script npm de lint da API usa `--fix`. |
| Web | `npm run build:web`, `npm run lint:web` e o `test:*` da feature em `apps/web`. Testes de browser podem exigir Chromium. |
| PDT Mobile | `npm run lint:mobile`, `npm --prefix apps/mobile run typecheck` e `npm --prefix apps/mobile test`. Para mudanças no build Android, use `npm --prefix apps/mobile run test:android-build`. |
| PDT Display | `npm run pdt-display:typecheck` e `npm --prefix apps/pdt-display test`. Para mudanças nos scripts de release, use `npm --prefix apps/pdt-display run test:android-release`. |
| Docker Compose | `docker compose --env-file .env -f infra/docker/docker-compose.yml config --quiet` com configuração local. |
| Documentação | Revise o diff e confira links e âncoras, comandos documentados e correspondência com o código e os guias existentes. |

Leia os pré-requisitos dos testes de integração antes de rodá-los. Use banco descartável para testes que escrevem dados ou aplicam migrations e revise a configuração das fontes externas. Validação de assinatura, upgrade e comportamento em aparelho segue o guia da release. Registre separadamente o que passou localmente e o que ainda depende de ambiente ou aparelho.
