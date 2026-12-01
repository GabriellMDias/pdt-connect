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

Envie `file`, `versionName` e `buildNumber` em multipart. O DTO aceita versão de até 32 caracteres no formato numérico de três partes, com sufixos opcionais de pré-release e metadados. O build é convertido em inteiro positivo. Um build repetido no canal retorna `409`. É possível armazenar ou destacar um build inferior que ainda esteja livre. O cliente compara o build recebido com o instalado ao oferecer atualização.

`required` e `publishNow` são opcionais. O conversor aceita booleanos e grafias como `sim`, `true`, `1`, `off` e `false`. Valores desconhecidos são tratados como ausentes. Por padrão o upload cria rascunho. `publishNow` publica e marca o destaque, retirando a marca das outras releases Mobile na mesma transação. O PATCH preserva campos omitidos, converte changelog vazio ou nulo em `null` e aceita as mesmas grafias booleanas. Despublicar limpa o destaque e a data. Publicar novamente atribui outra data. Remover o destaque não altera a marca de outra linha Mobile.

Multer grava em `uploads/mobile-updates/tmp` sob a raiz configurada. O limite padrão é 512 MiB, substituível por `MOBILE_RELEASE_APK_MAX_BYTES`. Ultrapassá-lo retorna `413`. A validação de arquivo exige extensão `.apk`, conteúdo e prefixo `PK`. O serviço calcula SHA-256 e tamanho, move o arquivo para `uploads/mobile-updates/android` e cria o registro. Se a gravação falhar, tenta remover o arquivo final e a transação reverte a mudança do destaque. Uma rejeição do DTO antes de entrar no handler pode deixar o temporário. A validação de assinatura e a conferência entre o build informado e o APK fazem parte do preflight. [Build e publicação](../applications/mobile/android-build.md#19-publicação-no-pdt-connect)

## Metadados e downloads

Entre as publicadas, o Mobile ordena por `isLatest`, `publishedAt`, `buildNumber` e `createdAt`, em ordem decrescente. Quando nenhuma tem destaque, uma data posterior pode selecionar um build menor. O histórico administrativo ordena por build. Ambos serializam `versionCode` com o valor de `buildNumber`. Metadados públicos expõem `required`, SHA-256, tamanho e link. O histórico usa `isRequired` e acrescenta autor e nomes de arquivo. O caminho no armazenamento não integra a resposta.

`downloadUrl` nos metadados públicos aponta para `latest/download`. Uma mudança de publicação entre a consulta e o download pode entregar bytes de outra release. No histórico, `downloadUrl` identifica o APK por ID e requer autenticação. `latestDownloadUrl` aponta para a rota pública variável. O serviço compõe URLs absolutas com protocolo da requisição ou `X-Forwarded-Proto` e o host recebido.

Os dois downloads Mobile usam `res.download` do Express. Entregam anexo com MIME de APK, tamanho, ETag fraco e suporte a `Range` e `If-None-Match` (`206`, `304`, `416`). O ETag do Express e o SHA-256 persistido têm finalidades distintas. O cliente usa o `404` de metadados como indicação de ausência de atualização. O instalador verifica existência e tamanho positivo do arquivo local antes de solicitar instalação. A rotina atual não compara SHA-256 ou tamanho anunciado. [Cliente Mobile](../../apps/mobile/src/features/app-update/services/app-update-api.ts) · [Instalador](../../apps/mobile/src/features/app-update/services/app-update-service.ts)

## Verificação

`pnpm test:contracts` exercita Multer, guard, serviço, arquivos e PostgreSQL descartáveis, incluindo o cliente de metadados Mobile apontado para a API de loopback. Os downloads usam bytes sintéticos que atendem à verificação do servidor. A homologação de APK assinada, proxy de produção e instalação em coletor segue o fluxo operacional. [Evidência](../validation/2026-11-19-mobile-releases.md) · [Ação H-03](../human-actions.md#h-03)
