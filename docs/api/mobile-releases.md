# Releases Android do PDT Mobile

A API administra arquivos e metadados de atualização do coletor. O Mobile e o Display usam a mesma tabela de releases, com builds únicos por produto e plataforma, permissões e diretórios próprios. A tela **Configurações > Mobile > Versoes Mobile** administra as releases. [OpenAPI parcial](../references/api/mobile-release.openapi.json) · [Dicionário](../references/database/configuration.md#publicmobileapprelease) · [Canal do Display](display-releases.md)

## Operações

Os caminhos abaixo partem de `/api/mobile-updates/android`. Nas rotas administrativas, o guard verifica o JWT, a situação do usuário e as concessões atuais.

| Método e caminho | Acesso | Resposta |
| --- | --- | --- |
| `GET /releases` | Uma entre `mobile-releases:consultar`, `mobile-releases:publicar` e `mobile-releases:baixar` | `200` com releases Mobile, inclusive rascunhos, por build decrescente |
| `POST /releases` | `mobile-releases:publicar` | `201` com release criada a partir de multipart |
| `PATCH /releases/:id` | `mobile-releases:publicar` | `200` com publicação, destaque, exigência e changelog atualizados |
| `GET /releases/:id/download` | Mesma regra da listagem | APK por ID, inclusive rascunho |
| `GET /latest` | Público | `200` com metadados ou `404` sem release publicada |
| `GET /latest/download` | Público | APK da release selecionada na chamada ou `404` sem release publicada |

Para rotas com ID, formato inválido retorna `400`. ID inexistente ou de outro produto retorna `404`. As rotas administrativas retornam `401` sem identidade válida e `403` sem concessão. A API Mobile oferece essas seis operações. A exclusão por ID e o download público por ID pertencem ao contrato Display.

## Upload, armazenamento e publicação

Criações e edições do Mobile usam um lock transacional do PostgreSQL por produto e plataforma. Duas publicações de builds diferentes podem ter sucesso. A última a gravar com `publishNow=true` fica em destaque, mesmo com build menor. Se o build se repetir, a segunda criação recebe `409` e a API tenta remover apenas o arquivo dessa tentativa. Em edições concorrentes, o PATCH lê os campos omitidos após obter o lock. [Prova HTTP](../validation/2026-12-18-android-release-concurrency.md)

Envie `file`, `versionName` e `buildNumber` em multipart. O DTO aceita versão de até 32 caracteres no formato numérico de três partes, com sufixos opcionais de pré-release e metadados. O build é convertido em inteiro positivo. Um build repetido no canal retorna `409`. É possível armazenar ou destacar um build inferior que ainda esteja livre. O cliente compara o build recebido com o instalado ao oferecer atualização.

`required` e `publishNow` são opcionais. O conversor aceita booleanos e grafias como `sim`, `true`, `1`, `off` e `false`. Valores desconhecidos são tratados como ausentes. Por padrão o upload cria rascunho. `publishNow` publica e marca o destaque, retirando a marca das outras releases Mobile na mesma transação. O PATCH preserva campos omitidos, converte changelog vazio ou nulo em `null` e aceita as mesmas grafias booleanas. Despublicar limpa o destaque e a data. Publicar novamente atribui outra data. Remover o destaque não altera a marca de outra linha Mobile.

Multer grava em `uploads/mobile-updates/tmp` sob a raiz configurada. O limite padrão é 512 MiB, substituível por `MOBILE_RELEASE_APK_MAX_BYTES`. Ultrapassá-lo retorna `413`. A validação de arquivo exige extensão `.apk`, conteúdo e prefixo `PK`. O serviço calcula SHA-256 e tamanho, move o arquivo para `uploads/mobile-updates/android` e cria o registro. Se a inserção falhar, a API tenta remover o arquivo final e a transação reverte a mudança do destaque. Se o banco devolver o ID e faltar a confirmação da transação, a API preserva a APK para [conferência](../operations/storage.md#confirmação-pendente-de-uma-release). Se o DTO ou o serviço rejeitar o envio, a API aguarda a tentativa de remover só o temporário daquela requisição. Uma falha de limpeza gera um aviso e preserva a resposta do erro original. A validação de assinatura e a conferência entre o build informado e o APK fazem parte do preflight. [Build e publicação](../applications/mobile/android-build.md#19-publicação-no-pdt-connect)

## Metadados e downloads

Entre as publicadas, o Mobile ordena por `isLatest`, `publishedAt`, `buildNumber` e `createdAt`, em ordem decrescente. Quando nenhuma tem destaque, uma data posterior pode selecionar um build menor. O histórico administrativo ordena por build. Ambos serializam `versionCode` com o valor de `buildNumber`. Metadados públicos expõem `required`, SHA-256, tamanho e link. O histórico usa `isRequired` e acrescenta autor e nomes de arquivo. O caminho no armazenamento não integra a resposta.

`downloadUrl` nos metadados públicos aponta para `latest/download`. Uma mudança de publicação entre a consulta e o download pode entregar bytes de outra release. No histórico, `downloadUrl` identifica o APK por ID e requer autenticação. `latestDownloadUrl` aponta para a rota pública variável. O serviço compõe URLs absolutas com protocolo da requisição ou `X-Forwarded-Proto` e o host recebido.

Os dois downloads Mobile usam `res.download` do Express. Entregam anexo com MIME de APK, tamanho, ETag fraco e suporte a `Range` e `If-None-Match` (`206`, `304`, `416`). O ETag serve à validação de cache. O Mobile faz um download completo e exige `200`.

## Verificação no coletor

1. O [cliente](../../apps/mobile/src/features/app-update/services/app-update-api.ts) interpreta `404` de metadados como ausência de atualização. Compara primeiro os builds e recorre à versão quando faltar um build positivo. O download interno exige `fileSizeBytes` inteiro positivo e `sha256` com 64 dígitos hexadecimais.
2. Antes de cada abertura do instalador, inclusive em **Abrir instalador**, o app [confere tamanho e SHA-256](../../apps/mobile/src/features/app-update/services/apk-integrity.ts) com os metadados da oferta aceita. A leitura usa blocos de até 64 KiB. Só depois o [instalador](../../apps/mobile/src/features/app-update/services/app-update-service.ts) gera o endereço `content://` e concede leitura ao Android. Em caso de download incompleto ou falha de verificação, tenta excluir a cópia do cache e interrompe a instalação.
3. **Tentar novamente** consulta a publicação atual. Se a oferta mudou, o app [pede nova confirmação](../../apps/mobile/src/features/app-update/services/app-update-policy.ts). Se não houver atualização aplicável, fecha o aviso, inclusive para uma oferta obrigatória retirada. Para a mesma oferta, repete o download com a URL recém-consultada. Falhas de rede e respostas sem versão, URL ou obrigatoriedade mantêm o aviso aberto.

Essa conferência depende dos metadados recebidos da API e vale para o download interno das versões do app que a incluem. O navegador baixa diretamente da URL pública. A assinatura e a compatibilidade com o aplicativo instalado continuam no [roteiro Android](../applications/mobile/android-build.md#19-publicação-no-pdt-connect).

## Verificação

`pnpm validate:mobile` e `pnpm test:contracts` cobrem a [verificação local e a troca de publicação via HTTP](../testing.md#releases-android-do-mobile). A homologação de APK assinada, proxy de produção e instalação em coletor segue o fluxo operacional. [Contrato inicial](../validation/2026-11-19-mobile-releases.md) · [Limpeza após rejeição](../validation/2026-12-15-android-upload-cleanup.md) · [Ação H-03](../human-actions.md#h-03)
