# PDT Display

Aplicativo Android TV/Google TV do monorepo PDT Connect. A implementação atual
cobre o primeiro acesso, a vinculação por código, a persistência segura da
credencial, o heartbeat e o cache local da configuração administrativa do
Display.

## Requisitos locais

- Node.js 20.19 ou superior
- Android Studio Iguana ou superior
- JDK 17 ou superior (o JBR incluído no Android Studio é suficiente)
- Android SDK com uma imagem Android TV ou Google TV API 31 ou superior

## Instalação

Na raiz do monorepo:

```powershell
npm.cmd --prefix apps/pdt-display install
```

## Executar no emulador

1. No Android Studio, abra **Device Manager** e inicie um AVD Android TV ou
   Google TV.
2. Confirme que o emulador está visível:

```powershell
adb devices
```

3. Na raiz do monorepo, gere o projeto nativo na primeira execução e instale o
   app no emulador:

```powershell
npm.cmd run pdt-display:android
```

Por padrão, o emulador acessa a API local em `http://10.0.2.2:4495/api`. Para
usar outro endereço na geração do app:

```powershell
$env:PDT_DISPLAY_API_URL = "http://SEU_IP:4495/api"
npm.cmd run pdt-display:android
```

O comando `expo run:android` gera `apps/pdt-display/android` quando necessário,
compila, instala o APK de desenvolvimento e inicia o Metro. O script seleciona
automaticamente um JDK 17+ e prioriza o JBR do Android Studio; use a variável
`PDT_DISPLAY_JAVA_HOME` somente se precisar indicar outro JDK.

Nas execuções seguintes, para iniciar somente o Metro para o development build
já instalado:

```powershell
npm.cmd run dev:pdt-display
```

## Verificações e build local

```powershell
npm.cmd run pdt-display:typecheck
npm.cmd --prefix apps/pdt-display run doctor
npm.cmd run pdt-display:build:android
```

O build debug fica no projeto Android gerado em
`apps/pdt-display/android/app/build/outputs/apk/debug/app-debug.apk`.

## Arquitetura inicial

- Expo SDK 54, alinhado com `apps/mobile`.
- React 19.1 e `react-native-tvos` na linha `0.81-stable`.
- Plugin `@react-native-tvos/config-tv` fixado em modo TV e Android TV
  obrigatório.
- Plugin local que neutraliza a exigência de tela em modo retrato inferida por
  activities transitivas do Dev Client, mantendo compatibilidade com TVs de
  orientação fixa.
- Ícone de TV reaproveitado da identidade existente e banner de launcher 16:9
  montado como recurso Android, sem criar uma segunda versão da marca.
- Projeto nativo gerado por Expo CNG e ignorado pelo Git.
- Dependências e lockfile locais ao `apps/pdt-display`; nada é importado do
  `apps/mobile`.
- A configuração autenticada é consultada em background, validada por completo
  e persistida somente quando a revisão recebida é válida e mais recente.
- Falhas de rede preservam o último snapshot; somente uma resposta `401` apaga
  credencial/configuração local e reinicia automaticamente a vinculação.
