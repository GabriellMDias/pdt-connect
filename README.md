# PDT Monorepo

Repositorio organizado em tres projetos:

- `apps/api`: backend NestJS + Prisma (tambem serve o build do frontend).
- `apps/web`: frontend React + Vite.
- `apps/mobile`: app mobile em Expo.

Infraestrutura Docker:

- `infra/docker/docker-compose.yml`
- `infra/docker/api.Dockerfile`

## Estrutura

```text
.
+-- apps
|   +-- api
|   +-- web
|   `-- mobile
+-- infra
|   `-- docker
+-- guides
+-- .env
`-- package.json
```

## Pre-requisitos

- Node.js 20+
- npm
- Docker e Docker Compose

## Desenvolvimento Local

Depois de instalar as dependências ou atualizar o código, aplique as migrations
antes de iniciar a API. Gerar o Prisma Client não atualiza o schema do banco:

```bash
npm run db:migrate:api
```

Instale dependencias de todos os apps:

```bash
npm run setup
```

Executar API:

```bash
npm run dev:api
```

Executar Web:

```bash
npm run dev:web
```

Executar Mobile:

```bash
npm run dev:mobile
```

Builds:

```bash
npm run build:api
npm run build:web
```

## Docker

Subir API + PostgreSQL:

```bash
npm run docker:up
```

Parar containers:

```bash
npm run docker:down
```

Parar e remover volumes:

```bash
npm run docker:down:volumes
```

## Variaveis de ambiente

Para autenticação de sistemas internos com contas PDT e consulta de identidade/permissões,
consulte o [contrato de integração](guides/integration-identity.md).

Use o arquivo `.env` na raiz do repositorio. Ele e lido pelo compose em `infra/docker/docker-compose.yml`.

Variaveis principais:

- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `POSTGRES_PORT`
- `POSTGRES_DB`
- `PORT`
- `DATABASE_URL`
- `SWAGGER_USER`
- `SWAGGER_PASSWORD`
- `JWT_SECRET`

## Observacoes

- O backend serve os arquivos estaticos do web buildados em `apps/web/dist`.
- `PDT_STORAGE_PATH` centraliza SPEDs, midias, imagens de produtos, APKs, demais
  uploads e preparo de backups. Consulte o [guia de armazenamento](guides/armazenamento-de-arquivos.md)
  antes de migrar uma instalacao existente. Sem essa variavel, as pastas legadas
  continuam sendo usadas durante a transicao.
- **Configuracoes → Arquivos** permite navegar, enviar/baixar arquivos gerais e
  consultar o espaco de arquivos e banco. Aplique as migrations e conceda as
  permissoes `storage:*` correspondentes; consulte o mesmo guia para limites e operacoes.
- O backup completo do Google Drive inclui banco, arquivos persistentes e
  configuracao em pacote criptografado. Configure a chave antes de implantar e
  resgate as midias do container antigo antes de alterar seus volumes; consulte o
  [guia de backup e restauracao](guides/backup-e-restauracao.md).
