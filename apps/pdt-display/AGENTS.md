# Instruções do PDT Display

O PDT Display é um app Expo independente para Android TV. Preserve o alias `react-native-tvos` e sua resolução no workspace. Consulte o [README do app](README.md) para executar e validar.

- Preserve pareamento, credencial do dispositivo, heartbeat e compatibilidade com a API. Mantenha a última configuração válida em falhas transitórias e siga o tratamento de revogação da integração afetada.
- Reuse os serviços de cache, conteúdo, player e atualização. Confira a continuidade do player durante falha de rede ou troca de revisão. Para mudanças de interface, verifique foco e navegação por controle remoto em TV ou emulador.
- Mantenha configuração nativa reproduzível via Expo CNG, plugins e `modules/pdt-display-device-health/`. Preserve a identidade da APK e o contrato de `versionCode` do [fluxo de release](../../guides/pdt-display-releases.md).
- Rode typecheck e testes do app. Mudanças em scripts de release também pedem `pnpm --filter "./apps/pdt-display" run test:android-release`. Valide requisitos nativos em Android TV quando o diff afetar o comportamento do dispositivo.
