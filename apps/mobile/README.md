# PDT Connect Mobile

Cliente operacional em Expo SDK 54, com coleta em loja, autenticação offline, sincronização de catálogos e transmissão de lançamentos. Consome a API do PDT Connect e mantém a operação local em SQLite.

## Estrutura principal

- `app/` contém as rotas do Expo Router.
- `src/database/` mantém SQLite, migrations e repositories.
- `src/features/` reúne as rotinas de negócio, bootstrap, sincronização, outbox, transmissão e atualização de APK.
- `src/features/shared/`, `src/components/` e `src/theme/` mantêm componentes, serviços e tokens reutilizados.
- `modules/pdt-sync-worker/` fornece o worker nativo Android.

## Desenvolvimento e operação

Após instalar as dependências do app, execute `pnpm run dev:mobile` na raiz para iniciar o Metro. Para usar um aparelho ou testar recursos nativos, siga as instruções do [guia de arquitetura e operação](../../guides/Mobile-Arquitetura-e-Operacao.md#build-e-teste-em-aparelho-real).

| Assunto | Guia |
| --- | --- |
| Arquitetura offline, rotinas, sync e outbox | [Arquitetura e operação](../../guides/Mobile-Arquitetura-e-Operacao.md) |
| Sessão, identidade do dispositivo e jobs persistentes | [Autenticação](docs/device-authentication.md), [transmissão](docs/background-transmission.md) |
| Componentes e tokens | [Identidade visual](../../guides/Identidade-Visual-Mobile.md) |
| Build assinado, testes em aparelho e publicação | [Build Android local](../../guides/mobile-local-android-build.md), [versionamento](../../guides/versionamento.md) |
| Alterar o app | [Instruções do Mobile](AGENTS.md), [checks existentes](../../docs/development.md#validação) |
