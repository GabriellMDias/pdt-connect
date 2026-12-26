# Instruções do PDT Mobile

O PDT Mobile usa Expo Router, React Native, SQLite e sincronização offline. Consulte o [guia de arquitetura e operação](../../docs/applications/mobile/architecture.md) e o [índice Mobile](README.md).

- Preserve o fluxo de escrita local, outbox e envio para `apps/api`. Reuse os repositories, o migrator SQLite e a transmissão compartilhada. Confira reabertura, retry, identidade estável do evento e compatibilidade com bancos locais já instalados.
- Ao alterar reenvio ou confirmação da outbox, rode `pnpm test:mobile-sync:postgres` a partir da raiz. O [cenário integrado](../../docs/applications/mobile/background-transmission.md#reenvio-da-outbox-após-perda-da-resposta-http) exercita a engine e o endpoint real com dados sintéticos.
- Documente toda tabela e coluna SQLite em `src/database/documentation.json` junto à migration. A geração usa as migrations reais em banco descartável, sem resetar o banco do aparelho.
- Mantenha a [sessão de usuário e a identidade do dispositivo](../../docs/applications/mobile/device-authentication.md) nos fluxos existentes. Ao mudar execução em segundo plano, confira o [contrato de transmissão](../../docs/applications/mobile/background-transmission.md) e o módulo nativo `modules/pdt-sync-worker/`.
- Reuse os componentes e tokens existentes. Siga o [guia de identidade visual](../../docs/components/mobile-visual-identity.md) ao alterar telas e mantenha as rotinas de leitura de código de barras utilizáveis no coletor.
- Execute testes, typecheck e lint com o filtro pnpm `./apps/mobile`. Confirme Expo e autolinking Android quando mudar dependências nativas. Para alterações de sync, câmera ou código nativo, exercite o fluxo aplicável em aparelho e registre o que foi verificado. Siga o [guia Android](../../docs/applications/mobile/android-build.md) para builds e atualizações.
- Ao mudar atualizações Android, confira `404`, seleção por build e troca de publicação entre consulta e download. Preserve a verificação de tamanho e SHA-256 antes de cada abertura do instalador. Rode `pnpm validate:mobile` e `pnpm test:contracts`. [Contrato de releases](../../docs/api/mobile-releases.md#verificação-no-coletor)

- Ao mudar contratos ou persistência, atualize a [documentação viva](../../docs/living-documentation.md) e rode `pnpm docs:generate` e `pnpm docs:check` na raiz com Node 24. Revise `components.docs.json` ao criar, remover ou alterar exports de componentes compartilhados; registre propósito, estados e acessibilidade.
