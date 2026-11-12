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
npm run setup
```

Use Node.js e npm compatíveis com os lockfiles dos apps. A [configuração local](docs/development.md#preparar-o-ambiente) detalha versões, PostgreSQL, variáveis de ambiente e migrations.

| Tarefa | Comando na raiz |
| --- | --- |
| API em desenvolvimento | `npm run dev:api` |
| Web em desenvolvimento | `npm run dev:web` |
| Metro do PDT Mobile | `npm run dev:mobile` |
| PDT Display em um emulador Android TV já iniciado | `npm run pdt-display:android` |
| Build da API e da Web | `npm run build` |

O [Docker Compose](infra/docker/docker-compose.yml) executa API e PostgreSQL. A imagem inclui o build Web, servido pela própria API. Prepare os volumes e a chave de backup conforme a [configuração do Compose](docs/development.md#docker-compose) antes de subir os serviços.

## Documentação

- Para contribuir, consulte as [instruções do repositório](AGENTS.md), o [fluxo de desenvolvimento](docs/development.md) e as instruções do app afetado.
- Para entender o sistema, comece pela [arquitetura](docs/architecture.md) e pelas [decisões arquiteturais](docs/adr/README.md).
- Para trabalhar com dados, componentes, operação ou releases, use o [índice de documentação](docs/README.md) e os [guias existentes](guides/README.md).
- Para acompanhar a adoção das práticas Orion, consulte o [plano de implementação](docs/implementation-plan.md) e as [decisões que dependem do mantenedor](docs/human-actions.md).
