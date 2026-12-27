# Como gerar e publicar uma APK do PDT Display

Este guia descreve o fluxo atual do monorepo para gerar uma APK **release**
assinada do PDT Display e publicá-la no PDT Connect. Execute os comandos a
partir da raiz do repositório, salvo quando houver indicação diferente.
As rotas, permissões, respostas e efeitos de armazenamento estão no
[contrato da API](../api/display-releases.md).

> O PDT Mobile e o PDT Display compartilham a infraestrutura de releases no
> backend, mas são canais distintos. O Display usa package, contador de build,
> permissões, diretório de arquivos e chave de assinatura próprios.

## Quando publicar

Publique uma atualização do PDT Display somente quando uma mudança no aplicativo das TVs for extremamente urgente. Mesmo uma atualização opcional pode exibir um aviso nas lojas e exigir intervenção em cada aparelho.

Em releases de rotina do PDT Connect, sincronize a versão do monorepo e preserve o contador Android e a publicação atual do Display. Mudanças de compilação, testes, documentação ou alinhamento de versões não justificam uma nova publicação nas TVs.

## Visão geral do fluxo

1. Preparar o backend/Web e o armazenamento persistente em produção.
2. Confirmar a identidade de assinatura do PDT Display.
3. Definir `versionName` e incrementar o `versionCode` quando necessário.
4. Executar testes e o preflight de release.
5. Gerar e validar a APK assinada.
6. Publicar em `/configuracoes/display/releases`.
7. Validar o download público e a detecção da versão pela TV.

## Fontes de verdade atuais

| Informação | Fonte |
| --- | --- |
| `versionName` | `package.json` > `version` |
| `versionCode` | `package.json` > `display.androidVersionCode` |
| Package Android | `com.gabrielmdias.pdtdisplay` |
| API de produção embutida na APK | `https://connect.pilardaterra.com.br/api` |
| Tela Web de releases | `/configuracoes/display/releases` |
| Saída final da APK | `apps/pdt-display/dist/android/` |

O `versionName` é a versão legível, por exemplo `2.7.0`. O `versionCode` é o
inteiro usado pelo Android para permitir a atualização, por exemplo `15`.
Toda APK distribuída depois de outra deve possuir `versionCode` maior, mesmo
quando o `versionName` for mantido.

## 1. Preparar a nova versão do PDT Connect em produção

Antes de publicar a primeira release do Display, confirme que a versão de API
e Web que contém o canal de releases já está implantada.

### 1.1 Aplicar migrations

A migration `20260907090000_display_app_releases` separa os canais Mobile e
PDT Display. A migration `20260907091000_display_release_permissions` cria as
permissões da tela.

Execute a migration com a configuração de banco **do ambiente de produção**:

```powershell
pnpm.cmd run db:migrate:api
```

Antes de executar, confirme que `DATABASE_URL` aponta realmente para o banco
de produção. Faça o backup operacional previsto para o banco antes da mudança.

As permissões utilizadas são:

- `display-releases:consultar`;
- `display-releases:publicar`;
- `display-releases:baixar`;
- `display-releases:excluir`.

O administrador global tem acesso. Para outros usuários, atribua pelo menos
consulta e publicação conforme a política de acesso do PDT Connect.

### 1.2 Garantir armazenamento persistente para os APKs

O backend grava as APKs em `uploads/display-updates/android/` dentro de
`PDT_STORAGE_PATH` quando a raiz central está configurada. No modo legado, a
pasta `uploads/` fica abaixo do diretório de execução da API. O armazenamento
temporário usa `uploads/display-updates/tmp/` no mesmo layout.

O Compose versionado usa a raiz central `/var/lib/pdt-connect`. Confira o
mapeamento efetivo do ambiente e o procedimento para instalações legadas.
[Compose](../../infra/docker/docker-compose.yml) · [Armazenamento e migração](storage.md)

Confirme no servidor que:

- o volume/mapeamento existe no deploy real;
- o usuário do processo da API pode criar, ler, renomear e excluir arquivos;
- o diretório participa do backup de arquivos da aplicação;
- uma recriação/reinicialização do container não apaga uma APK publicada.

O limite padrão de upload é 512 MiB. Ele pode ser alterado no ambiente da API:

```dotenv
DISPLAY_RELEASE_APK_MAX_BYTES=536870912
```

Se houver Nginx, proxy, ingress ou CDN, o limite de corpo da requisição e o
timeout de upload dessa camada também precisam aceitar o tamanho da APK. Um
erro HTTP `413` normalmente indica limite do proxy, não da tela Web.

### 1.3 Validar URL pública atrás do proxy

A API constrói links absolutos usando host/protocolo da requisição e os
headers encaminhados pelo proxy. Confirme que o proxy envia corretamente
`Host` e `X-Forwarded-Proto`, para o link ser HTTPS e apontar ao domínio
público correto.

## 2. Preparação única da máquina de build

### 2.1 Pré-requisitos

- Node.js compatível com o monorepo;
- dependências de `apps/pdt-display` instaladas;
- Android Studio e Android SDK;
- Android Build Tools contendo `aapt` e `apksigner`;
- JDK 17 ou superior; o JBR do Android Studio é suportado;
- keystore de produção exclusiva e permanente do PDT Display.

Instale as dependências do Display preservando o lockfile:

```powershell
pnpm.cmd install --frozen-lockfile
```

### 2.2 Criar a keystore somente para a primeira release

Se a chave de produção do PDT Display já existe, **não gere outra**. Use a
mesma chave em todas as versões. Trocar a assinatura impede atualizar a APK já
instalada e obriga a desinstalação do aplicativo.

Para a primeira release, uma chave pode ser criada com o `keytool` do Android
Studio. Ajuste apenas o caminho de destino:

```powershell
$keytool = "$env:ProgramFiles\Android\Android Studio\jbr\bin\keytool.exe"
& $keytool -genkeypair -v `
  -storetype PKCS12 `
  -keystore "C:\PDT\secrets\pdt-display-release.keystore" `
  -alias "pdt-display" `
  -keyalg RSA `
  -keysize 2048 `
  -validity 10000
```

O comando solicitará as senhas de forma interativa. Não coloque senhas na
linha de comando, em scripts versionados ou em logs.

Faça imediatamente uma cópia de segurança da keystore e das credenciais em um
cofre seguro. Sem essa chave não será possível atualizar as TVs já instaladas.

### 2.3 Configurar assinatura fora do repositório

Copie os nomes de propriedades documentados em
`apps/pdt-display/android-signing.properties.example` para:

```text
%USERPROFILE%\.gradle\gradle.properties
```

Exemplo estrutural — substitua os valores localmente e nunca os versione:

```properties
PDT_DISPLAY_UPLOAD_STORE_FILE=C:/PDT/secrets/pdt-display-release.keystore
PDT_DISPLAY_UPLOAD_KEY_ALIAS=pdt-display
PDT_DISPLAY_UPLOAD_STORE_PASSWORD=<senha-do-keystore>
PDT_DISPLAY_UPLOAD_KEY_PASSWORD=<senha-da-chave>
PDT_DISPLAY_JAVA_HOME=C:/Program Files/Android/Android Studio/jbr
```

Em caminhos do `gradle.properties` no Windows, prefira `/` em vez de `\`.
Arquivos `.keystore`, `.jks` e os `.env.*.local` já são ignorados pelo Git,
mas mantenha os segredos fora do checkout.

### 2.4 Fixar a identidade de produção esperada

O preflight exige uma destas duas referências:

#### Primeira release, ainda sem APK oficial

Obtenha o SHA-256 do certificado da keystore:

```powershell
& $keytool -list -v `
  -keystore "C:\PDT\secrets\pdt-display-release.keystore" `
  -alias "pdt-display"
```

Copie apenas o fingerprint SHA-256 para o `gradle.properties`:

```properties
PDT_DISPLAY_RELEASE_CERT_SHA256=<fingerprint-sha-256-do-certificado>
```

O fingerprint é do **certificado de assinatura**, não o SHA-256 do arquivo
APK.

#### Releases seguintes

Guarde uma APK oficial atualmente instalada nas TVs em um local seguro ou em
`apps/pdt-display/reference/` e configure o caminho absoluto da APK no seu checkout:

```properties
PDT_DISPLAY_RELEASE_REFERENCE_APK=C:/caminho/do/checkout/apps/pdt-display/reference/pdt-display-atual.apk
```

O conteúdo de `apps/pdt-display/reference/` é ignorado pelo Git. O preflight
usa a referência para conferir package, assinatura e se o novo `versionCode`
é realmente maior. Depois que houver APK oficial, prefira essa referência e
remova/deixe vazio `PDT_DISPLAY_RELEASE_CERT_SHA256`, evitando duas fontes de
verdade divergentes.

## 3. Definir versão e build da release

Primeiro consulte o estado atual:

```powershell
pnpm.cmd run display:version:show
```

Compare também o build informado com o maior build já exibido em
`/configuracoes/display/releases`.

Escolha **um** dos fluxos abaixo. Não execute ambos para a mesma release.

### Opção A — nova versão funcional e novo build do Display

Este comando incrementa a versão SemVer compartilhada pelo monorepo e, na
mesma operação, incrementa o contador Android do Display:

```powershell
pnpm.cmd run display:version:bump patch
```

Troque `patch` por `minor` ou `major` quando for a decisão de versionamento.
Como a versão SemVer é global, API, Web, Mobile e Display recebem o novo valor,
mas somente o `display.androidVersionCode` é incrementado.

### Opção B — a versão do PDT Connect já foi incrementada

Se o deploy que será publicado já alterou `package.json > version`, incremente
somente o build do Display:

```powershell
pnpm.cmd run display:buildcode:bump
```

### Opção C — primeira APK e build atual nunca foi usado

Se não existe release do Display publicada e o valor atual nunca foi instalado
ou enviado, ele pode ser usado sem incremento. Confirme isso na tela de
releases e na APK de referência antes de decidir.

Após qualquer alteração, confira novamente:

```powershell
pnpm.cmd run display:version:show
git diff -- package.json apps/pdt-display/package.json
```

Registre as mudanças de versão junto com o código da release. Não altere
`apps/pdt-display/app.json` manualmente: a configuração efetiva é derivada de
`package.json` por `apps/pdt-display/app.config.ts`.

## 4. Validar antes do build

Execute:

```powershell
pnpm.cmd run pdt-display:typecheck
pnpm.cmd --filter "./apps/pdt-display" run test
pnpm.cmd --filter "./apps/pdt-display" run test:android-release
pnpm.cmd --filter "./apps/pdt-display" run doctor
pnpm.cmd run display:build:check
```

O `display:build:check` valida, entre outros pontos:

- JDK 17+;
- presença de `aapt` e `apksigner`;
- package `com.gabrielmdias.pdtdisplay`;
- `versionName` e `versionCode` efetivos do Gradle;
- ambiente e URL HTTPS de produção;
- keystore não-debug;
- certificado de produção esperado;
- `versionCode` superior ao APK de referência.

Não contorne uma falha do preflight e não use uma APK debug para publicação.
Também não use `expo prebuild --clean` como tentativa de corrigir o build: o
script oficial já executa o prebuild necessário sem limpeza destrutiva.

## 5. Gerar a APK release

Na raiz do repositório:

```powershell
pnpm.cmd run display:build:apk
```

O script:

1. carrega a assinatura sem imprimi-la;
2. força `APP_ENV=production`;
3. executa o prebuild Android;
4. valida os metadados Gradle efetivos;
5. executa `assembleRelease`;
6. verifica assinatura, package, versão, build, modo não-debug e `arm64-v8a`;
7. copia a APK validada para `dist/android`;
8. calcula SHA-256 e cria o arquivo `.sha256` correspondente.

Ao final, o terminal informa versão, `versionCode`, caminho, tamanho, SHA-256
e um prefixo do certificado. O artefato segue o formato:

```text
apps/pdt-display/dist/android/pdt-display-<versao>-<versionCode>-release.apk
apps/pdt-display/dist/android/pdt-display-<versao>-<versionCode>-release.apk.sha256
```

Exemplo:

```text
apps/pdt-display/dist/android/pdt-display-2.7.0-15-release.apk
```

Opcionalmente, repita a verificação explícita do arquivo final:

```powershell
pnpm.cmd run display:build:verify "apps/pdt-display/dist/android/pdt-display-2.7.0-15-release.apk"
```

E confirme o hash calculado pelo Windows:

```powershell
Get-FileHash `
  "apps/pdt-display/dist/android/pdt-display-2.7.0-15-release.apk" `
  -Algorithm SHA256
```

Compare o resultado com o arquivo `.sha256`. Faça um teste de instalação em
um emulador/TV de homologação antes de publicar:

```powershell
adb devices
adb install -r "apps/pdt-display/dist/android/pdt-display-2.7.0-15-release.apk"
```

O `-r` testa uma atualização por cima da versão anterior. Se o Android acusar
assinatura incompatível, pare: não publique até localizar a keystore correta.

## 6. Publicar no PDT Connect Web

1. Acesse o PDT Connect de produção com um usuário autorizado.
2. Abra `/configuracoes/display/releases`.
3. No card **Upload de APK**, selecione somente o arquivo `.apk`; não selecione
   o `.sha256`.
4. Informe em **Versão** exatamente o `versionName` exibido pelo build.
5. Informe em **Build** exatamente o `versionCode` exibido pelo build.
6. Descreva as alterações no **Changelog**.
7. Deixe **Atualização obrigatória** desmarcada, salvo quando houver uma decisão
   operacional explícita e esse comportamento tiver sido homologado.
8. Para disponibilizar imediatamente, mantenha **Publicar e marcar como versão
   mais recente** marcado.
9. Clique em **Enviar APK** e aguarde a confirmação de sucesso.

O backend valida extensão, arquivo vazio, prefixo `PK`,
limite de tamanho, build duplicado e build inferior/igual ao maior build já
cadastrado no canal PDT Display. Ele calcula novamente o SHA-256 no servidor;
o navegador não informa esse hash como fonte confiável.

Se o upload for feito sem publicação imediata, use depois as ações **Publicar**
e **Marcar como latest** no histórico. O destaque organiza a administração e a
TV consulta o maior build publicado. Apenas releases publicadas podem ser
baixadas pelo link público e descobertas pelas TVs. [Regras de publicação e cache](../api/display-releases.md)

## 7. Validar a publicação

Na própria tela, confira:

- versão e build exibidos no resumo;
- selo **Mais recente**;
- situação **Publicada**;
- tamanho e SHA-256;
- changelog;
- link e QR Code de download público.

Copie o link público e abra-o em uma janela anônima, sem sessão do PDT Connect.
Para uma release específica, o formato atual é:

```text
https://connect.pilardaterra.com.br/api/display-updates/android/public/releases/<id>/download
```

Atalhos públicos para a release publicada mais recente:

```text
GET https://connect.pilardaterra.com.br/api/display-updates/android/latest
GET https://connect.pilardaterra.com.br/api/display-updates/android/latest/download
```

O link deve responder por HTTPS, com `Content-Type` de APK, tamanho correto e
nome de arquivo semelhante a:

```text
pdt-display-<versao>+<versionCode>.apk
```

O PDT Display consulta os metadados por uma rota autenticada com a credencial
própria da TV:

```text
GET /api/displays/app-release
```

O aplicativo compara `versionCode`, não o texto de `versionName`. A checagem
ocorre após a inicialização sem bloquear o player, quando o app volta ao
foreground respeitando o intervalo, e periodicamente a cada 6 horas.

Para homologar o updater sem aguardar o intervalo:

1. instale numa TV/emulador uma APK oficial com build menor;
2. publique a nova APK com build maior;
3. encerre e abra novamente o PDT Display ou retorne-o ao foreground;
4. confirme o aviso de nova versão;
5. escolha **Atualizar** com o controle remoto;
6. aguarde download e validação de tamanho/SHA-256;
7. autorize **Permitir desta fonte**, se o Android solicitar;
8. confirme a instalação no instalador do Android;
9. abra novamente o app e confira a versão/build na telemetria do Display.

## 8. Checklist antes de considerar concluído

- [ ] Migrations do canal PDT Display aplicadas em produção.
- [ ] Usuário de publicação possui as permissões necessárias.
- [ ] Diretório `uploads/` está em volume persistente e com backup.
- [ ] Limite do proxy aceita o tamanho da APK.
- [ ] Keystore é a mesma usada na versão anterior e está em backup seguro.
- [ ] `versionCode` é maior que o maior build já distribuído.
- [ ] API de produção efetiva está correta e usa HTTPS.
- [ ] Typecheck, testes, Doctor e `display:build:check` passaram.
- [ ] APK release foi gerada e verificada.
- [ ] Atualização por `adb install -r` passou em homologação.
- [ ] Versão e build digitados no Web correspondem à APK.
- [ ] Release está publicada e marcada como mais recente.
- [ ] Link público funciona sem autenticação.
- [ ] Uma TV com build anterior detectou, baixou e instalou a atualização.

## 9. Problemas comuns

### `JDK 17+ não encontrado`

Configure `PDT_DISPLAY_JAVA_HOME` apontando para o JBR do Android Studio ou
para outro JDK 17+ válido.

### `Assinatura do PDT Display incompleta`

Revise as quatro propriedades `PDT_DISPLAY_UPLOAD_*` no
`%USERPROFILE%/.gradle/gradle.properties`. Não cole seus valores em issues ou
logs.

### `O certificado configurado difere da identidade de produção`

Não gere outra chave. Localize a keystore usada para assinar a APK oficial e
confira a APK de referência.

### `versionCode deve ser maior que a release de referência`

Execute `pnpm.cmd run display:buildcode:bump`, confira o novo valor e repita o
preflight.

### Upload rejeitado por build duplicado ou inferior

O canal PDT Display exige progressão monotônica. Incremente o build, gere uma
nova APK e envie novamente. Não basta alterar o número digitado no formulário:
ele precisa estar embutido na APK gerada.

### HTTP 413 ou upload interrompido

Confira `DISPLAY_RELEASE_APK_MAX_BYTES`, limite de corpo, timeout do proxy e
espaço em disco no servidor.

### Link gerado com HTTP ou host interno

Revise `Host`, `X-Forwarded-Proto` e a configuração de proxy reverso.

### APK desaparece após reiniciar/recriar a API

Confira o volume que atende a raiz `PDT_STORAGE_PATH` ou a pasta `uploads/` no
modo legado. Confirme o caminho e a existência do arquivo antes de republicar.

## 10. Rollback seguro

O Android não instala um `versionCode` menor sobre um maior. Para reverter uma
mudança de aplicativo:

1. restaure no código a implementação estável desejada;
2. mantenha a mesma keystore e o mesmo package;
3. gere uma nova release com `versionCode` **maior** que o problemático;
4. publique essa nova APK como mais recente.

Não tente fazer rollback publicando a APK antiga com build menor e não troque a
chave de assinatura. Excluir uma release do Web remove o cadastro e seu arquivo
no servidor, mas não rebaixa uma APK já instalada nas TVs.
