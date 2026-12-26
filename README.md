# PDT Connect

PDT Connect reúne quatro aplicações para operações de loja, administração, análises e comunicação em telas Android TV.

| Aplicação | Responsabilidade | Tecnologia |
| --- | --- | --- |
| [API](apps/api) | Regras de negócio, autorização, integrações, sincronização e entrega do build Web | NestJS, Prisma e PostgreSQL |
| [Web](apps/web/README.md) | Administração, rotinas operacionais, relatórios e dashboards | React, Vite e Material UI |
| [PDT Mobile](apps/mobile/README.md) | Coleta em loja, operação offline e sincronização com a API | Expo, React Native e SQLite |
| [PDT Display](apps/pdt-display/README.md) | Vinculação de TVs e reprodução de playlists, mídia e informações de loja | Expo, React Native TV e SQLite |

## Desenvolvimento local

```bash
git clone git@github.com:GabriellMDias/pdt-connect.git
cd pdt-connect
pnpm install --frozen-lockfile
```

Use Node.js compatível e a versão de pnpm fixada no `package.json` da raiz. A [configuração local](docs/development.md#preparar-o-ambiente) detalha versões, PostgreSQL, variáveis de ambiente e migrations.

| Tarefa | Comando na raiz |
| --- | --- |
| API em desenvolvimento | `pnpm run dev:api` |
| Web em desenvolvimento | `pnpm run dev:web` |
| Metro do PDT Mobile | `pnpm run dev:mobile` |
| PDT Display em um emulador Android TV já iniciado | `pnpm run pdt-display:android` |
| Build da API e da Web | `pnpm run build` |

O [Docker Compose](infra/docker/docker-compose.yml) executa API e PostgreSQL. A imagem inclui o build Web, servido pela própria API. Prepare os volumes e a chave de backup conforme a [configuração do Compose](docs/development.md#docker-compose) antes de subir os serviços.

Use `pnpm validate` para os [checks canônicos dos quatro apps e da CI](docs/ci.md). Docker e Chromium são necessários para o perfil de integração; o runtime de produção permanece Node 20.

## Documentação

- Com `pnpm run dev:web`, abra [localhost:5173/docs](http://localhost:5173/docs) na mesma porta da Web. Para iniciar apenas o [portal local](docs/living-documentation.md#portal-local), use `pnpm docs:serve` com a porta 5173 livre.
- Para validar contratos e uma jornada Web/API/PostgreSQL com banco descartável, consulte a [validação reproduzível](docs/testing.md).
- Para contribuir, consulte as [instruções do repositório](AGENTS.md), o [fluxo de desenvolvimento](docs/development.md) e as instruções do app afetado.
- Para entender o sistema, comece pela [arquitetura](docs/architecture.md) e pelas [decisões arquiteturais](docs/adr/README.md).
- Para trabalhar com dados, componentes, operação ou releases, use o [índice de documentação](docs/README.md) e os [guias existentes](docs/catalog.md).
- Para acompanhar a modernização incremental, consulte o [plano de implementação](docs/implementation-plan.md) e as [decisões que dependem do mantenedor](docs/human-actions.md).

A [documentação viva](docs/living-documentation.md) deriva [tabelas e colunas](docs/references/database/README.md), [componentes UI](docs/references/components/README.md) e [rotas/DTOs da API](docs/references/api/README.md). Use Node 24 e `pnpm docs:generate`, `pnpm docs:check` e `pnpm docs:test` para mantê-la.
