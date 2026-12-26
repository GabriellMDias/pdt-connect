# Build Android local do PDT Connect

## 1. Visão geral

O PDT Connect pode gerar APK e AAB Android diretamente no computador do
desenvolvedor, sem usar a fila do EAS Build. O comando oficial de APK é:

```powershell
pnpm.cmd run mobile:build:apk
```

O fluxo usa o Gradle Wrapper do projeto Android gerado, aplica versão e
assinatura por um init script externo, valida o certificado e copia o artefato
para `apps/mobile/dist/android/`.

O build **não** publica automaticamente na API, não instala o APK e não cria ou
substitui credenciais.

## 2. Diagnóstico da configuração encontrada

- O workspace pnpm instala a partir do `pnpm-lock.yaml` da raiz. Os aliases de build selecionam `apps/mobile`.
- O package mobile é `pdt-mobile`.
- O aplicativo usa Expo SDK 54, React Native 0.81 e Gradle Wrapper 8.14.3.
- `apps/mobile/android` existe na máquina analisada, mas é ignorada pelo Git e
  não possui arquivos rastreados. Ela é uma saída de CNG/prebuild, não a fonte
  canônica versionada.
- Não existe pasta iOS nativa rastreada.
- O módulo `apps/mobile/modules/pdt-sync-worker` é a fonte nativa rastreada. O
  autolinking Expo o resolve como `pdt-sync-worker`.
- O APK release local anterior contém
  `PdtSyncHeadlessTaskService`, `PdtSyncTransferJobService` e
  `SystemForegroundService`; também contém `arm64-v8a`, `armeabi-v7a`, `x86` e
  `x86_64`.
- R8/minificação está desabilitado por padrão no projeto gerado. O build local
  não altera essa decisão.
- Package/application ID confirmado:
  `com.gabrielmdias.pdtmobile`.
- Configuração Android atual: `minSdk 24`, `compileSdk 36`,
  `targetSdk 36`, Build Tools 36 e NDK `27.1.12297006`.
- `app.config.ts` lê `version` e `mobile.androidVersionCode` do
  `package.json` da raiz. Esses valores são a fonte versionada usada tanto pelo
  Expo Config quanto pelo build local.
- O `eas.json` não explicita `cli.appVersionSource`, `autoIncrement` nem
  `credentialsSource`. O build local usa deliberadamente o `package.json` da
  raiz. O EAS continua resolvendo credenciais remotamente por padrão; antes de
  alternar entre build local e EAS, consulte e sincronize o estado de versão
  remoto em vez de presumir que ele coincide com o checkout.
- O perfil EAS `android-apk` continua disponível e configura
  `APP_ENV=production`.
- Não existe `.easignore` separado no checkout. Os novos padrões globais e do
  mobile mantêm keystores, `credentials.json` e artefatos fora do Git; se um
  `.easignore` for criado futuramente, ele deverá repetir essa proteção.
- A produção resolve a API para
  `https://connect.pilardaterra.com.br/api` em `app.config.ts`; não depende de
  uma variável armazenada exclusivamente no EAS.
- A raiz possuía configuração de signing por variáveis, mas o caminho local do
  keystore não existe mais. Por segurança, o preflight bloqueia um novo build.
- O último APK release local validado usa `versionName 2.6.0`,
  `versionCode 10205`, package correto e certificado não-debug. O código
  versionado foi alinhado para `10205`; um novo release precisa usar valor
  explicitamente superior.

## 3. Estratégia escolhida

O build usa diretamente:

```text
apps/mobile/android/gradlew.bat :app:assembleRelease
```

No Linux/macOS, o mesmo script Node seleciona `./gradlew`.

O script `apps/mobile/scripts/build-android-local.mjs`:

1. seleciona JDK 17 ou superior;
2. localiza o Android SDK;
3. valida Expo Config e autolinking;
4. lê signing sem imprimir valores;
5. compara o certificado do keystore com um APK oficial anterior;
6. executa Gradle com
   `apps/mobile/scripts/android-local-build.init.gradle`;
7. valida package, versão, assinatura, certificado, arquiteturas e ausência de
   `debuggable`;
8. copia o APK/AAB para `apps/mobile/dist/android`;
9. gera o arquivo `.sha256`.

O init script Gradle é rastreado e evita depender de alterações manuais no
`build.gradle` gerado. Ele não afeta builds EAS, pois somente é passado pelo
comando local.

Não foi usado `eas build --local`, que não é a opção principal para Windows.
Também não foi executado `expo prebuild`, `expo prebuild --clean` ou qualquer
regeneração da pasta Android durante esta preparação.

## 4. Requisitos

- Windows 10/11;
- Node.js compatível com Expo SDK 54;
- pnpm e dependências instaladas pelo [workspace](../../development.md#preparar-o-ambiente);
- Android Studio;
- JDK 17 ou superior — o JBR 21 do Android Studio foi validado;
- Android SDK Platform 36;
- Android SDK Build Tools 36;
- Android SDK Platform-Tools;
- NDK `27.1.12297006`;
- CMake `3.22.1`, quando solicitado pela toolchain nativa;
- projeto `apps/mobile/android` gerado;
- keystore oficial existente;
- APK oficial anterior para comparação.

## 5. Instalação pelo Android Studio

No SDK Manager, instale:

1. Android SDK Platform 36;
2. Android SDK Build-Tools 36;
3. Android SDK Platform-Tools;
4. Android SDK Command-line Tools;
5. NDK (Side by side) `27.1.12297006`;
6. CMake `3.22.1`.

Não escolha versões diferentes apenas para eliminar um aviso sem verificar a
compatibilidade com Expo/React Native.

## 6. JAVA_HOME

O script tenta, nesta ordem:

1. `PDT_JAVA_HOME`;
2. `ANDROID_STUDIO_JBR`;
3. JBR do Android Studio no caminho padrão do Windows;
4. `JAVA_HOME`.

Exemplo temporário no PowerShell:

```powershell
$env:PDT_JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
```

Para persistir no usuário:

```powershell
[Environment]::SetEnvironmentVariable(
  'PDT_JAVA_HOME',
  'C:\Program Files\Android\Android Studio\jbr',
  'User'
)
```

O `JAVA_HOME` global pode continuar apontando para outra instalação; o script
prioriza `PDT_JAVA_HOME`.

## 7. ANDROID_HOME e PATH

Exemplo para a sessão atual:

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:PATH = "$env:ANDROID_HOME\platform-tools;$env:PATH"
```

Persistência:

```powershell
[Environment]::SetEnvironmentVariable(
  'ANDROID_HOME',
  "$env:LOCALAPPDATA\Android\Sdk",
  'User'
)
```

O script também procura automaticamente o SDK no caminho padrão do Windows.

## 8. Pasta Android e CNG

`apps/mobile/android` é gerada e ignorada. Na máquina atual ela já existe e é
usada diretamente.

Em um clone novo, pare antes de gerar se houver customizações nativas locais não
portadas para módulos/plugins. Depois de confirmar `app.config.ts`, plugins e
`modules/pdt-sync-worker`, a geração inicial permitida é:

```powershell
cd apps/mobile
pnpm.cmd exec expo prebuild --platform android
```

Não use `--clean`. O build normal nunca executa prebuild automaticamente.

Após a geração, volte à raiz e execute o preflight. O signing e o versionamento
local são aplicados pelo init script, sem editar o `build.gradle` gerado.

## 9. Obtenção do keystore existente

Não gere outro keystore. Uma chave nova causa
`INSTALL_FAILED_UPDATE_INCOMPATIBLE` nos aparelhos instalados.

No diretório mobile:

```powershell
cd apps/mobile
pnpm.cmd dlx eas-cli credentials -p android
```

No gerenciador:

1. escolha o projeto/perfil Android já utilizado;
2. selecione a credencial de produção existente;
3. baixe a credencial;
4. não escolha opções de gerar, substituir ou enviar uma nova chave;
5. mova o arquivo para um diretório seguro fora do repositório.

Se houver dúvida sobre qual credencial foi usada, baixe primeiro o APK publicado
na tela de releases e compare o certificado antes de construir.

## 10. Propriedades seguras do Gradle

Copie somente a estrutura de
`apps/mobile/android-signing.properties.example` para:

```text
%USERPROFILE%\.gradle\gradle.properties
```

Exemplo:

```properties
PDT_UPLOAD_STORE_FILE=C:/caminho/seguro/pdt-connect-release.keystore
PDT_UPLOAD_KEY_ALIAS=alias-existente
PDT_UPLOAD_STORE_PASSWORD=senha-existente
PDT_UPLOAD_KEY_PASSWORD=senha-existente
PDT_RELEASE_REFERENCE_APK=C:/caminho/seguro/pdt-connect-atual.apk
```

Use `/` em caminhos Windows para evitar escapes de propriedades Java.

Também são aceitas as variáveis legadas:

- `ANDROID_RELEASE_STORE_FILE`;
- `ANDROID_RELEASE_KEY_ALIAS`;
- `ANDROID_RELEASE_STORE_PASSWORD`;
- `ANDROID_RELEASE_KEY_PASSWORD`.

Valores do terminal têm prioridade, seguidos pelas propriedades globais do
Gradle, `.env.production.local` e `.env` da raiz. O padrão recomendado é o
arquivo global do Gradle. Nenhum valor é impresso.

Opcionalmente, `PDT_RELEASE_CERT_SHA256` pode guardar o SHA-256 público do
certificado, mas somente após validação operacional. Não confunda com o
SHA-256 do arquivo APK.

## 11. APK de referência

`PDT_RELEASE_REFERENCE_APK` deve apontar para um APK oficial já distribuído. O
script compara:

- package name;
- certificado SHA-256;
- certificado não-debug;
- `versionCode`.

Se não houver caminho configurado, o preflight pode usar o
`app-release.apk` anterior ainda presente no diretório gerado. Essa conveniência
é local; outro desenvolvedor deve baixar uma release oficial.

O fingerprint não foi hardcoded no repositório.

## 12. Variáveis de produção

O script força:

```text
APP_ENV=production
EAS_BUILD_PROFILE=android-apk
```

O preflight executa Expo Config e exige:

- package `com.gabrielmdias.pdtmobile`;
- versão igual ao `package.json` da raiz;
- ambiente `production`;
- `API_URL` igual a `PROD_API_URL`;
- URL HTTPS.

Não crie `.env.development` para builds release. Secrets de runtime não são
necessários para a configuração mobile atual.

## 13. Comandos

Na raiz:

```powershell
pnpm.cmd run mobile:version:show
pnpm.cmd run mobile:build:check
pnpm.cmd run mobile:build:apk
pnpm.cmd run mobile:build:aab
pnpm.cmd run mobile:build:clean
pnpm.cmd run mobile:build:verify C:\caminho\arquivo.apk
```

No package mobile:

```powershell
pnpm.cmd run build:check
pnpm.cmd run build:android:apk
pnpm.cmd run build:android:aab
pnpm.cmd run build:android:clean
pnpm.cmd run build:android:verify C:\caminho\arquivo.apk
```

`clean` executa somente `gradlew clean`. Não remove `node_modules`, banco
SQLite, código, keystore, credenciais ou módulos nativos.

## 14. Incremento de versão

Fonte de verdade:

```json
{
  "version": "2.6.0",
  "mobile": {
    "androidVersionCode": 10205
  }
}
```

Para incrementar versão e `versionCode` juntos:

```powershell
pnpm.cmd run mobile:version:bump patch
```

Também são aceitos `minor` e `major`. A ação é explícita, informa as alterações
e não roda como parte do build.

Para incrementar somente o código Android:

```powershell
pnpm.cmd run mobile:buildcode:bump
```

O preflight bloqueia `versionCode` menor ou igual ao APK de referência. Não há
timestamp ou incremento implícito.

## 15. Geração do APK

Depois do preflight sem erros:

```powershell
pnpm.cmd run mobile:build:apk
```

O bundle JavaScript é gerado pelo plugin React Native usando
`bundleCommand = export:embed`; em seguida Gradle executa
`:app:assembleRelease`.

O build não executa `clean`, não publica e não instala.

## 16. Artefatos

APK:

```text
apps/mobile/dist/android/pdt-connect-<version>-<versionCode>-release.apk
```

AAB:

```text
apps/mobile/dist/android/pdt-connect-<version>-<versionCode>-release.aab
```

Cada artefato recebe um `.sha256`. Builds anteriores não são removidos; somente
o mesmo nome de versão/código é substituído.

O AAB é secundário neste projeto. O script confirma a assinatura e o
certificado do bundle; package e versão permanecem garantidos pelo Expo Config,
pelo init script Gradle e pelo preflight. A validação pós-build completa de
package, versão, arquiteturas e `debuggable` é feita no APK, que é o artefato
realmente distribuído pelo PDT Connect.

`dist/`, APKs de referência, keystores, `credentials.json` e propriedades
locais de signing estão ignorados pelo Git.

## 17. Validação do APK

O build usa `apksigner` e `aapt` para falhar quando:

- o APK não está assinado;
- o certificado é debug;
- o certificado difere da release oficial;
- o package name mudou;
- `versionName` ou `versionCode` divergem;
- `versionCode` não supera a referência;
- o manifesto é debuggable;
- `arm64-v8a` está ausente;
- o artefato encontrado é debug.

Validação manual:

```powershell
& "$env:ANDROID_HOME\build-tools\36.0.0\apksigner.bat" `
  verify --verbose --print-certs `
  apps/mobile/dist/android/pdt-connect-2.6.1-10206-release.apk
```

Não divulgue a chave privada. O certificado e seu fingerprint são públicos.

## 18. Teste de atualização via ADB

Não é executado automaticamente.

Com uma versão oficial anterior instalada:

```powershell
adb install -r C:\caminho\pdt-connect-2.6.1-10206-release.apk
```

Valide:

1. instalação sem desinstalar a versão anterior;
2. SQLite e dados locais preservados;
3. login online e offline;
4. nome do dispositivo;
5. lojas;
6. sincronização/outbox;
7. transmissão em background;
8. atualização posterior pelo fluxo da API.

Se ocorrer incompatibilidade de certificado, não desinstale o aplicativo para
“resolver”; isso apagaria dados e esconderia o problema.

## 19. Publicação no PDT Connect

Abra:

```text
Configurações > Mobile > Versoes Mobile
```

Informe exatamente:

- arquivo APK;
- `versionName`;
- `buildNumber`, igual ao `versionCode`;
- changelog;
- se a versão é obrigatória;
- se deve ser publicada imediatamente.

Revise o SHA-256 e tamanho mostrados pelo build. Marque como mais recente ou
obrigatória somente após teste de atualização. Nenhum comando desta tarefa faz
upload automático.

A prioridade de publicação, as permissões e a diferença entre download por ID
e download da release atual estão no [contrato da API](../../api/mobile-releases.md).

### Verificar a atualização no coletor

Use um coletor de teste e uma API isolada. A versão instalada deve incluir
a [verificação do arquivo](../../api/mobile-releases.md#verificação-no-coletor).
Prepare dois builds mais novos assinados com o mesmo certificado.

1. Confira se a oferta corresponde ao primeiro build. Antes de tocar em
   **Atualizar**, altere a publicação para o segundo build no ambiente de teste.
2. Confirme que o app recusa a APK diferente sem abrir o instalador. Toque em
   **Tentar novamente** e confira a nova oferta antes de aceitar o download.
3. Observe a resposta da interface durante a verificação em um coletor típico.
   Cancele a instalação no Android e use **Abrir instalador** para repetir a
   verificação da cópia local. Confira também a retomada após permitir a instalação.
4. Conclua a atualização sobre a versão anterior. Verifique o build instalado,
   o acesso ao app e a preservação das pendências locais de sincronização.

O download pelo navegador fica fora desta verificação. Confira a assinatura
do artefato no preflight de cada build.

## 20. EAS Build como alternativa

O fluxo anterior permanece disponível:

```powershell
pnpm.cmd run mobile:build:eas:apk
```

O EAS continua usando o perfil `android-apk` e suas credenciais remotas. Para
evitar divergência, primeiro consulte o estado remoto:

```powershell
cd apps/mobile
pnpm.cmd dlx eas-cli build:version:get -p android -e android-apk
```

Se o projeto estiver configurado para versão remota, o comando oficial
`eas build:version:sync -p android -e android-apk` copia esse valor para o
projeto nativo. Como `apps/mobile/android` é gerado e ignorado, confirme também
que `package.json` e Expo Config continuam com o valor pretendido antes de
qualquer build. Para inicializar ou alterar o valor remoto, use
`eas build:version:set`; não mude `cli.appVersionSource` silenciosamente.

Não configure um keystore diferente no EAS e não altere o application ID.

## 21. Validação realizada nesta preparação

- `mobile:version:show`: `2.6.0` / `10205`;
- testes do script de build: 8 aprovados;
- lint, typecheck e 83 testes mobile: aprovados;
- Expo Config de produção e autolinking: aprovados;
- Gradle Wrapper e `:app:tasks`: aprovados com JDK 21;
- APK oficial local anterior: assinatura, certificado, package, versão,
  arquiteturas, serviços do worker e ausência de `debuggable` validados;
- Expo Doctor: 16 de 18 verificações aprovadas. Restaram um aviso sobre
  `app.json` (que é importado explicitamente por `app.config.ts`) e diferenças
  de patch em sete pacotes Expo. São avisos preexistentes e não justificam
  atualizar dependências nesta tarefa.

O APK/AAB novo não foi gerado: o preflight encontrou corretamente duas
condições bloqueantes — o arquivo do keystore oficial configurado não está
presente e `versionCode 10205` não supera o APK de referência `10205`. Isso
evita produzir um APK incompatível ou um downgrade. Depois de recuperar a
credencial e executar um incremento explícito, repita o preflight e o build.

## 22. Troubleshooting

### `JAVA_HOME não configurado`

Configure `PDT_JAVA_HOME` para o JBR do Android Studio. JDK 8 não é compatível.

### `SDK location not found`

Configure `ANDROID_HOME` ou instale o SDK pelo Android Studio. Confira Platform
36, Build Tools 36 e Platform-Tools.

### `Keystore file not found`

O caminho configurado não existe. Baixe o keystore já usado pelo EAS. Não gere
outro.

### `Keystore was tampered with` ou `No key with alias`

Senha ou alias estão incorretos. Revise a credencial existente sem imprimir os
valores. Não substitua a chave.

### `INSTALL_FAILED_UPDATE_INCOMPATIBLE`

O certificado do APK difere do instalado. Não desinstale o app. Recupere a
credencial correta e compare com o APK oficial.

### `INSTALL_FAILED_VERSION_DOWNGRADE`

O `versionCode` é menor ou igual ao instalado. Execute um incremento explícito
e gere novamente.

### Falha no bundle JavaScript

Execute typecheck e lint, confirme `APP_ENV=production`, Expo Config, imports e
resolução do Metro. Não altere a URL de produção para contornar o erro.

### Módulo nativo não encontrado

Execute:

```powershell
cd apps/mobile
.\node_modules\.bin\expo-modules-autolinking.cmd search --platform android --json
```

Confirme `pdt-sync-worker`, seu `expo-module.config.json`, Gradle e manifesto.
Não refatore o worker como solução de build.

### Memória insuficiente do Gradle

Feche outros builds e revise `org.gradle.jvmargs` com base na memória disponível.
O projeto usa `-Xmx2048m`. Não aumente cegamente; observe heap e quantidade de
daemons primeiro.

### Download do Gradle bloqueado

Na primeira execução, o Wrapper baixa a distribuição oficial 8.14.3. Libere
acesso a `services.gradle.org` ou execute em uma rede permitida. Não troque a
versão do Wrapper apenas para contornar a rede.

## 23. Arquivos que nunca devem ser commitados

- `*.jks`;
- `*.keystore`;
- `credentials.json`;
- senhas ou aliases reais;
- `%USERPROFILE%\.gradle\gradle.properties`;
- `.env` e `.env.production.local`;
- APK/AAB de `dist`;
- APKs de referência;
- `android/local.properties`;
- relatórios que revelem configuração privada.

Antes de entregar:

```powershell
git status --short
git check-ignore -v apps/mobile/release.keystore
git check-ignore -v apps/mobile/credentials.json
git check-ignore -v apps/mobile/dist/android/test.apk
```

## 24. Checklist operacional

1. recuperar keystore oficial do EAS;
2. baixar APK oficial atual para referência;
3. preencher propriedades globais do Gradle;
4. executar `mobile:version:show`;
5. incrementar versão/versionCode explicitamente;
6. executar `mobile:build:check`;
7. executar lint, typecheck, testes e Expo Doctor;
8. gerar APK;
9. testar `adb install -r`;
10. publicar manualmente na tela de releases.
