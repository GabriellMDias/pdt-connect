# Instruções do PDT Mobile

O PDT Mobile usa Expo Router, React Native, SQLite e sincronização offline. Consulte o [guia de arquitetura e operação](../../guides/Mobile-Arquitetura-e-Operacao.md) e o [índice Mobile](README.md).

- Preserve o fluxo de escrita local, outbox e envio para `apps/api`. Reuse os repositories, o migrator SQLite e a transmissão compartilhada. Confira reabertura, retry, identidade estável do evento e compatibilidade com bancos locais já instalados.
- Mantenha a [sessão de usuário e a identidade do dispositivo](docs/device-authentication.md) nos fluxos existentes. Ao mudar execução em segundo plano, confira o [contrato de transmissão](docs/background-transmission.md) e o módulo nativo `modules/pdt-sync-worker/`.
- Reuse os componentes e tokens existentes. Siga o [guia de identidade visual](../../guides/Identidade-Visual-Mobile.md) ao alterar telas e mantenha as rotinas de leitura de código de barras utilizáveis no coletor.
- Execute testes, typecheck e lint com o filtro pnpm `./apps/mobile`. Confirme Expo e autolinking Android quando mudar dependências nativas. Para alterações de sync, câmera ou código nativo, exercite o fluxo aplicável em aparelho e registre o que foi verificado. Siga o [guia Android](../../guides/mobile-local-android-build.md) para builds e atualizações.
