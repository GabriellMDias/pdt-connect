# Contrato de releases do PDT Display

O canal PDT Display usa a tabela `MobileAppRelease` com `product=PDT_DISPLAY` e `platform=ANDROID`. O mesmo build pode existir no canal Mobile, que tem rotas e permissões próprias. As nove operações estão no OpenAPI gerado a partir dos controllers. Para compilar, assinar e homologar uma APK em aparelho, siga o procedimento operacional. [Tabela](../references/database/configuration.md#publicmobileapprelease) · [OpenAPI](../references/api/display-release.openapi.json) · [Guia de release](../operations/display-releases.md)

## Rotas e identidade

As rotas administrativas e públicas da tabela usam o prefixo `/api/display-updates/android`. As permissões administrativas abaixo usam o prefixo `display-releases:` e valem para o canal inteiro.

| Operação | Acesso | Sucesso |
| --- | --- | --- |
| `GET /releases` | JWT de operador e uma entre `consultar`, `publicar`, `baixar` | `200`, lista incluindo rascunhos em ordem decrescente de build |
| `POST /releases` | JWT de operador e `publicar` | `201`, metadados administrativos da release criada |
| `PATCH /releases/:id` | JWT de operador e `publicar` | `200`, metadados administrativos atualizados |
| `DELETE /releases/:id` | JWT de operador e `excluir` | `204`, sem corpo |
| `GET /releases/:id/download` | JWT de operador e uma entre `consultar`, `publicar`, `baixar` | `200`, arquivo, inclusive de rascunho |
| `GET /latest` | Público | `200`, metadados da release publicada com maior build |
| `GET /latest/download` | Público | `200`, arquivo da release publicada com maior build |
| `GET /public/releases/:id/download` | Público | `200`, arquivo da release publicada indicada pelo ID |
| `GET /api/displays/app-release` | Credencial Bearer de uma TV vinculada | `200`, metadados públicos mais `serverTime` |

JWT ou credencial de TV ausente ou inválida recebe `401` na rota que exige essa identidade. JWT válido sem a permissão esperada recebe `403`. ID malformado recebe `400`. A ausência de APK publicada, ID de outro canal ou tentativa pública de obter um rascunho recebe `404`. A revogação da credencial recusa a consulta autenticada da TV. Os downloads publicados têm acesso anônimo próprio, inclusive depois da revogação de uma TV. [Controller administrativo](../../apps/api/src/mobile-updates/display-updates-admin.controller.ts) · [Controller público](../../apps/api/src/mobile-updates/display-updates-public.controller.ts) · [Vínculo da TV](display-pairing.md)

## Upload, publicação e exclusão

Envie `multipart/form-data` com `file`, `versionName` e `buildNumber`. A versão precisa seguir o padrão numérico `major.minor.patch` com sufixos opcionais de pré-release e build, até 32 caracteres. O build é convertido para inteiro positivo e precisa superar o maior build cadastrado do canal, incluindo rascunhos. Duplicatas e builds inferiores recebem `409`. `changelog` é opcional e perde espaços externos. Texto ausente ou vazio vira `null`.

`required` e `publishNow` são opcionais. O DTO aceita booleanos e strings como `sim`, `on`, `false` e `off`. Valores não reconhecidos são tratados como omitidos. Na criação, a omissão equivale a `false`. `publishNow=true` publica e destaca a nova release, retirando o destaque anterior no mesmo canal. A API calcula tamanho e SHA-256 a partir do arquivo recebido e gera `pdt-display-<versionName>+<buildNumber>.apk` para download. O arquivo deve ter extensão `.apk`, tamanho positivo e prefixo `PK`. A validação de package, certificado, arquitetura e versão embutida é feita no fluxo de build assinado. `413` indica que o limite de upload da API foi excedido. [DTO de criação](../../apps/api/src/mobile-updates/dto/create-mobile-release.dto.ts) · [Validação operacional](../operations/display-releases.md#4-validar-antes-do-build)

O PATCH aceita `isPublished`, `isLatest`, `isRequired` e `changelog`. Booleanos omitidos, nulos ou não reconhecidos preservam o valor anterior. `changelog: null` ou string vazia limpa o texto. `isLatest` só fica efetivo em registro publicado. Publicar um rascunho ou salvar um destaque publicado pode receber `409` quando existe build maior no canal, inclusive em rascunho. Ao retirar o destaque atual, o serviço tenta destacar outro registro publicado com maior build. As consultas `latest` do Display sempre escolhem o maior build publicado, independentemente do destaque administrativo. [Serviço compartilhado](../../apps/api/src/mobile-updates/mobile-updates.service.ts)

O PostgreSQL coordena criações, edições e exclusões com um lock transacional próprio do canal Display. Após obter o lock, a criação confere novamente o maior build, inclusive rascunhos. Se o build 14 entrar primeiro, uma tentativa simultânea de cadastrar o 13 recebe `409`. Uma edição que aguarda a exclusão da mesma release recebe `404` se a exclusão for confirmada. [Prova HTTP](../validation/2026-12-18-android-release-concurrency.md)

Na criação, a API move a APK para um caminho próprio do envio antes da transação Prisma. Se a inserção falhar, a transação desfaz a mudança de destaque e a API tenta remover esse arquivo. Se o banco devolver o ID e faltar a confirmação da transação, a API preserva a APK para [conferência](../operations/storage.md#confirmação-pendente-de-uma-release). Em caso de rejeição pelo DTO ou pelo serviço, a API aguarda a tentativa de remover o temporário daquela requisição em `uploads/display-updates/tmp`. Uma falha de limpeza gera um aviso e preserva a resposta original. A exclusão de uma release recompõe o destaque quando aplicável e tenta remover a APK após o commit. Uma interrupção ou falha de disco pode deixar arquivos órfãos. [Armazenamento](../operations/storage.md) · [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)

## Metadados e transferência

- A resposta administrativa inclui estado de publicação/destaque, nome de arquivo e usuário de criação quando presente. `downloadUrl` aponta para o link público por ID, que só abre depois da publicação. Para rascunhos, use a rota administrativa de download.
- A resposta pública inclui `versionName`, `buildNumber`, `versionCode`, `required`, `publishedAt`, `changelog`, `sha256`, `fileSizeBytes` e o endereço absoluto por ID. `versionCode` repete `buildNumber`. A API usa `Host` e `X-Forwarded-Proto` quando fornecido, conforme a configuração do proxy. O cliente da TV admite URLs da própria origem com o caminho público de releases do canal.
- Os downloads retornam o arquivo como anexo. O download administrativo usa o tipo APK inferido pelo Express. Os públicos usam o MIME salvo, que aceita os tipos APK, ZIP e binário genérico. `Range` pode gerar `206` com `Content-Range` ou `416` para um intervalo fora do arquivo. A revalidação pode gerar `304` sem corpo.
- As respostas públicas de arquivo usam SHA-256 persistido como `ETag`. `latest/download` usa `public, max-age=60` e o download por ID usa `public, max-age=31536000, immutable`. Despublicar ou excluir impede novos downloads na origem. Uma cópia previamente armazenada em cache pode continuar disponível conforme o prazo já publicado.
- A TV compara `versionCode` com o build instalado. A rotina de atualização confere tamanho e SHA-256 antes de oferecer o arquivo ao instalador Android. [Cliente HTTP](../../apps/pdt-display/src/display/display-api.ts) · [Validação do updater](../../apps/pdt-display/src/update/display-update-domain.ts)

## Verificação

`pnpm test:contracts` exercita JWT, permissões, pareamento, Prisma, Multer e armazenamento reais. A fixture cria banco e pasta descartáveis e confere respostas JSON com Ajv e downloads por bytes e cabeçalhos. O cliente HTTP da TV consulta a API em loopback e seu parser valida a resposta e o hash do arquivo recebido. A homologação de assinatura, instalação e retomada do updater em Android TV segue o roteiro operacional. [Teste HTTP](../../apps/api/test/display-release.http.cjs) · [Contrato inicial](../validation/2026-11-16-display-releases.md) · [Limpeza após rejeição](../validation/2026-12-15-android-upload-cleanup.md) · [Homologação](../operations/display-releases.md#7-validar-a-publicação)
