# Guia de Versionamento

Este monorepo usa versionamento centralizado para `API`, `Web`, `Mobile` e `PDT Display`.

## Fonte oficial

A fonte oficial da versao funcional do produto fica em:

- [package.json](../../package.json)

O mesmo arquivo tambem concentra o contador Android monotonicamente crescente:

```json
{
  "version": "2.2.2",
  "mobile": {
    "androidVersionCode": 10204
  },
  "display": {
    "androidVersionCode": 12
  }
}
```

## O que cada campo significa

- `version`: versao funcional usada por `API`, `Web`, `Mobile` e `PDT Display`, seguindo SemVer.
- `mobile.androidVersionCode`: inteiro crescente exigido pelo Android para upgrades reais de APK.
- `display.androidVersionCode`: contador Android independente do PDT Display.

## Arquivos sincronizados

O script de sincronizacao atualiza:

- [package.json](../../package.json)
- [apps/api/package.json](../../apps/api/package.json)
- [apps/web/package.json](../../apps/web/package.json)
- [apps/mobile/package.json](../../apps/mobile/package.json)
- [apps/pdt-display/package.json](../../apps/pdt-display/package.json)

O `pnpm-lock.yaml` registra resoluções de dependências. As alterações de versão do produto atualizam os manifestos.

No mobile, a configuracao nativa final vem de:

- [apps/mobile/app.config.ts](../../apps/mobile/app.config.ts)

Ela injeta:

- `expo.version = package.json.version`
- `android.versionCode = package.json.mobile.androidVersionCode`
- `android.package = com.gabrielmdias.pdtmobile`

## Comandos disponiveis

Na raiz do monorepo:

```bash
pnpm run db:migrate:api
pnpm run version:sync
pnpm run version:set 2.2.3
pnpm run version:bump patch
pnpm run version:bump minor
pnpm run version:bump major
pnpm run mobile:buildcode:bump
pnpm run display:buildcode:bump
pnpm run display:build:check
pnpm run display:build:apk
```

## O que cada comando faz

- `db:migrate:api`: aplica as migrations pendentes da API no banco atual.
- `version:sync`: copia a versao da raiz para API, Web, Mobile e PDT Display.
- `version:set -- X.Y.Z`: define uma versao especifica e sincroniza os `package.json`.
- `version:bump -- patch|minor|major`: incrementa a versao SemVer da raiz e sincroniza as quatro aplicações.
- `mobile:buildcode:bump`: incrementa em `+1` o `mobile.androidVersionCode` na raiz.
- `display:buildcode:bump`: incrementa somente o `display.androidVersionCode`.
- `display:build:check`: valida versão, ambiente e assinatura do PDT Display.
- `display:build:apk`: gera e valida a APK release assinada do PDT Display.

## Regras praticas de evolucao

- `API`: acompanha `package.json.version`.
- `Web`: acompanha `package.json.version` e expoe a versao via `VITE_APP_VERSION`.
- `Mobile`: usa `version` como `versionName` e `mobile.androidVersionCode` como `buildNumber`.
- `PDT Display`: usa `version` como `versionName` e `display.androidVersionCode` como `versionCode`.

Suba o `mobile.androidVersionCode` sempre que uma nova APK Android for distribuida.
Suba o `display.androidVersionCode` sempre que uma nova APK do PDT Display for distribuida.

## Releases com novas permissões

1. Cadastre cada novo código estático no [catálogo da API](../../apps/api/prisma/seed/jsons/permissions.json). Informe o rótulo e marque `useStorePermission` como `true` quando houver escopo de loja. Confira o [grupo da tela](../../apps/api/src/config/permissions/permission-groups.ts).
2. Inclua o catálogo na imagem, como faz o [Dockerfile](../../infra/docker/api.Dockerfile). Após as migrations, a inicialização da API [cadastra os códigos ausentes](../api/permissions.md#cadastro-na-inicialização). O deploy pode continuar usando `prisma migrate deploy` seguido de `node dist/main.js`, sem executar o seed completo.
3. Depois da publicação, confira os códigos em **Configurações → Permissões** com o filtro **Todas**. A liberação de acesso continua sob decisão do administrador.

## Quando gerar nova APK

Gere uma nova APK sempre que houver:

- correcao ou feature mobile que precise chegar ao aparelho
- alteracao nativa ou configuracional do app mobile
- nova distribuicao Android fora da Play Store

## Fluxo recomendado para release com mobile

### Quando a release muda a versao funcional

1. Atualize a versao SemVer.
2. Incremente o build Android.
3. Rode as validacoes necessarias.
4. Se houver mudanca de schema no backend, aplique as migrations da API.

Comandos:

```bash
pnpm run version:bump patch
pnpm run mobile:buildcode:bump
pnpm run db:migrate:api
```

### Quando a release muda so a APK Android

1. Mantenha `version` se fizer sentido.
2. Incremente o build Android.
3. Gere e publique a nova APK.
4. Se houver mudanca de schema no backend, aplique as migrations antes de operar a release.

Comando minimo:

```bash
pnpm run mobile:buildcode:bump
```

## Changelog e publicacao

Cada APK publicada deve registrar changelog na tela administrativa do web:

- [apps/web/src/pages/configuracoes/mobile-releases/MobileReleasesPage.tsx](../../apps/web/src/pages/configuracoes/mobile-releases/MobileReleasesPage.tsx)

O changelog fica salvo no backend junto da release e e exibido no fluxo de update do mobile.

## Build Android

O fluxo principal esta pronto para EAS APK:

- [apps/mobile/eas.json](../../apps/mobile/eas.json)
- [apps/mobile/package.json](../../apps/mobile/package.json)

Comando:

```bash
cd apps/mobile
pnpm run build:android:apk
```

## Continuidade com o app antigo

Para atualizar por cima do app legado ja instalado no aparelho, o app novo precisa manter:

- `android.package = com.gabrielmdias.pdtmobile`
- a mesma assinatura Android da release antiga

Sem isso, o Android nao reconhece a APK nova como upgrade do app anterior.
