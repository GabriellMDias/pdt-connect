# Instruções do PDT Display

O PDT Display é um app Expo independente para Android TV. Preserve o alias `react-native-tvos` e sua resolução no workspace. Consulte o [README do app](README.md) para executar e validar.

- Preserve pareamento, credencial do dispositivo, heartbeat e compatibilidade com a API. Mantenha a última configuração válida em falhas transitórias e siga o tratamento de revogação da integração afetada.
- Ao alterar pareamento, autenticação, configuração ou entrega de conteúdo, rode `pnpm test:contracts` na raiz. Preserve a distinção entre TV física e Display lógico, o alias legado pendente e as revisões independentes de programação/produtos. [Pareamento](../../docs/api/display-pairing.md) · [Configuração](../../docs/api/display-configuration.md) · [Conteúdo](../../docs/api/display-content.md)
- Reuse os serviços de cache, conteúdo, player e atualização. Confira a continuidade do player durante falha de rede ou troca de revisão. Para mudanças de interface, verifique foco e navegação por controle remoto em TV ou emulador.
- Para mudanças na consulta de clima, valide `locationKey`, descarte de observação de outra tela/cidade e idade de `observedAt`. Rode `pnpm test:contracts` e os testes do app. [Clima no Display](../../docs/api/display-weather.md)
- Para mudanças de cache, ativação ou limpeza, rode `pnpm test:display:continuity` na raiz com Node 24. A suíte usa arquivos e SQLite descartáveis e exercita a decisão do player. Registre separadamente a homologação de reprodução em TV. [Continuidade de conteúdo](../../docs/applications/display/content-continuity.md)
- Ao evoluir o SQLite de produtos, atualize `src/content/database.documentation.json` junto ao inicializador/migration e regenere a referência. Documente todas as tabelas e colunas, incluindo estados de staging/ativação do cache.
- Mantenha configuração nativa reproduzível via Expo CNG, plugins e `modules/pdt-display-device-health/`. Preserve a identidade da APK e o contrato de `versionCode` do [fluxo de release](../../docs/operations/display-releases.md).
- Para mudanças na consulta de atualização, rode `pnpm test:contracts`. O ensaio conecta o cliente da TV à API em loopback e verifica origem do link, build, tamanho e SHA-256. A instalação exige o roteiro em aparelho. [Contrato HTTP](../../docs/api/display-releases.md)
- Rode typecheck e testes do app. Mudanças em scripts de release também pedem `pnpm --filter "./apps/pdt-display" run test:android-release`. Valide requisitos nativos em Android TV quando o diff afetar o comportamento do dispositivo.

- Ao mudar contratos ou persistência, atualize a [documentação viva](../../docs/living-documentation.md) e rode `pnpm docs:generate` e `pnpm docs:check` na raiz com Node 24. Revise `components.docs.json` ao criar, remover ou alterar exports de componentes compartilhados; registre propósito, estados e acessibilidade.
