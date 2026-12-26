# Banco: configuration

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [public.MobileAppRelease](#publicmobileapprelease)
- [public.Notification](#publicnotification)
- [public.NotificationRecipient](#publicnotificationrecipient)
- [public.ParameterDefinition](#publicparameterdefinition)
- [public.ParameterGroup](#publicparametergroup)
- [public.ParameterValue](#publicparametervalue)

## public.MobileAppRelease

Artefato Android de Mobile ou Display, checksum, versão, publicação e política de atualização.

Responsável: **API de Releases, Web de Configuração e Operação** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/configuration.json).

O upload associa um arquivo persistente à release. Administra publicação e destaque por produto e plataforma. Display admite exclusão pela API e tenta remover o arquivo após apagar a linha. Inclua registros e arquivos no backup.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"MobileAppRelease_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| platform | "MobileAppPlatform" | não | — | — | INTERNAL | Plataforma à qual pertence o dispositivo ou artefato distribuído. | Não aceita NULL. |
| versionName | text | não | — | — | INTERNAL | Versão semântica do aplicativo no artefato Android. | Não aceita NULL. |
| buildNumber | integer | não | — | — | INTERNAL | Número informado na publicação e serializado também como versionCode, único por produto e plataforma. Confira no preflight se coincide com o APK. | Não aceita NULL. |
| storagePath | text | não | — | — | INTERNAL | Caminho relativo/chave do arquivo na raiz administrada; nunca contém os bytes do arquivo. | Não aceita NULL. |
| downloadFilename | text | não | — | — | INTERNAL | Nome sugerido ao cliente no download do artefato. | Não aceita NULL. |
| originalFilename | text | não | — | — | INTERNAL | Nome original do arquivo enviado à aplicação. | Não aceita NULL. |
| mimeType | text | não | — | — | INTERNAL | Tipo MIME registrado no upload. Os downloads via Express podem derivar o Content-Type do nome/extensão da APK. | Não aceita NULL. |
| fileSizeBytes | bigint | não | — | — | INTERNAL | Tamanho do arquivo em bytes. | Não aceita NULL. |
| sha256 | text | não | — | — | INTERNAL | Hash SHA-256 do conteúdo usado na verificação de integridade. | Não aceita NULL. |
| changelog | text | sim | — | — | INTERNAL | Descrição das alterações disponibilizadas na release. | Sem notas de versão. O serviço normaliza texto vazio ou composto só de espaços para null. |
| isPublished | boolean | não | false | — | INTERNAL | Indica disponibilidade pública no fluxo autorizado de distribuição do aplicativo. | Não aceita NULL. |
| isLatest | boolean | não | false | — | INTERNAL | Marca destaque dentro do produto e plataforma. Mobile prioriza a marca na seleção pública. Display consulta o maior build publicado. | Não aceita NULL. |
| isRequired | boolean | não | false | — | INTERNAL | Indica atualização obrigatória segundo o contrato de distribuição. | Não aceita NULL. |
| publishedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante de publicação do recurso ou artefato. | Sem publicação vigente registrada. Despublicar limpa o instante; publicar de novo atribui outra data. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| createdByUserId | integer | sim | — | — | INTERNAL | Usuário que criou a configuração, versão ou artefato. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| product | "AppReleaseProduct" | não | 'PDT_MOBILE'::"AppReleaseProduct" | — | INTERNAL | Produto de destino do artefato: Mobile ou Display. | Não aceita NULL. |

### Chaves, restrições e índices de MobileAppRelease

- **MobileAppRelease_createdByUserId_fkey**: `FOREIGN KEY ("createdByUserId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **MobileAppRelease_pkey**: `CREATE UNIQUE INDEX "MobileAppRelease_pkey" ON public."MobileAppRelease" USING btree (id)`
- **MobileAppRelease_pkey**: `PRIMARY KEY (id)`
- **MobileAppRelease_product_platform_buildNumber_key**: `CREATE UNIQUE INDEX "MobileAppRelease_product_platform_buildNumber_key" ON public."MobileAppRelease" USING btree (product, platform, "buildNumber")`
- **MobileAppRelease_product_platform_isLatest_publishedAt_idx**: `CREATE INDEX "MobileAppRelease_product_platform_isLatest_publishedAt_idx" ON public."MobileAppRelease" USING btree (product, platform, "isLatest", "publishedAt" DESC)`
- **MobileAppRelease_product_platform_isPublished_createdAt_idx**: `CREATE INDEX "MobileAppRelease_product_platform_isPublished_createdAt_idx" ON public."MobileAppRelease" USING btree (product, platform, "isPublished", "createdAt" DESC)`

## public.Notification

Conteúdo compartilhado da notificação; a caixa de entrada é determinada pelos vínculos de destinatário.

Responsável: **API e Web de Notificações** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/configuration.json).

Criada junto aos destinatários por gravação aninhada. Excluir da caixa remove somente o vínculo do usuário, inclusive o último; o conteúdo permanece e não há expurgo automático nesse fluxo.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"Notification_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| type | text | não | — | — | INTERNAL | Discriminador textual usado pelos consumidores; o DTO de criação exige string, sem enum ou tamanho mínimo. | Não aceita NULL. |
| title | text | não | — | — | INTERNAL | Título apresentado ao destinatário; a criação HTTP aceita inclusive string vazia e não aplica trim. | Não aceita NULL. |
| message | text | não | — | — | INTERNAL | Mensagem apresentada ao destinatário da notificação. | Não aceita NULL. |
| data | jsonb | sim | — | — | INTERNAL | Payload JSON de contexto/navegação. A criação HTTP atual aceita objetos, arrays e escalares; a coluna não obriga formato de objeto. | Payload de contexto não informado. Omissão ou null na criação são retornados como null; não equivale a objeto vazio. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |

### Chaves, restrições e índices de Notification

- **Notification_pkey**: `CREATE UNIQUE INDEX "Notification_pkey" ON public."Notification" USING btree (id)`
- **Notification_pkey**: `PRIMARY KEY (id)`

## public.NotificationRecipient

Destinatário da notificação e momento de leitura, sem duplicar seu conteúdo.

Responsável: **API e Web de Notificações** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/configuration.json).

Par notificação/usuário único, criado junto ao conteúdo. Marcar leitura altera só este vínculo; excluir da caixa o remove sem apagar conteúdo ou vínculos de outros destinatários.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"NotificationRecipient_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| notificationId | integer | não | — | — | INTERNAL | Notificação entregue ao destinatário. | Não aceita NULL. |
| userId | integer | não | — | — | INTERNAL | Destinatário e dono do estado de leitura; listagem, leitura e exclusão usam a identidade do JWT, sem aceitar outro usuário como alvo. | Não aceita NULL. |
| readAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da confirmação de leitura pelo destinatário. | Notificação não lida para esse usuário. Marcar como não lida também restaura NULL. |

### Chaves, restrições e índices de NotificationRecipient

- **NotificationRecipient_notificationId_fkey**: `FOREIGN KEY ("notificationId") REFERENCES "Notification"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **NotificationRecipient_notificationId_userId_key**: `CREATE UNIQUE INDEX "NotificationRecipient_notificationId_userId_key" ON public."NotificationRecipient" USING btree ("notificationId", "userId")`
- **NotificationRecipient_pkey**: `CREATE UNIQUE INDEX "NotificationRecipient_pkey" ON public."NotificationRecipient" USING btree (id)`
- **NotificationRecipient_pkey**: `PRIMARY KEY (id)`
- **NotificationRecipient_userId_fkey**: `FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **NotificationRecipient_userId_readAt_idx**: `CREATE INDEX "NotificationRecipient_userId_readAt_idx" ON public."NotificationRecipient" USING btree ("userId", "readAt")`

## public.ParameterDefinition

Contrato de um parâmetro: código, tipo, escopo e grupo.

Responsável: **API de Configuração** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/configuration.json).

Definições mantidas por migrations/seeds e serviços internos; as rotas de parameters só editam valores. Tipo e escopo orientam a conversão e a validação de gravação, sem impor CHECK físico aos valores históricos.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"ParameterDefinition_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| code | text | não | — | — | INTERNAL | Código único e sensível a maiúsculas usado na consulta e edição do parâmetro. | Não aceita NULL. |
| description | text | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| type | "ParameterType" | não | 'STRING'::"ParameterType" | — | INTERNAL | STRING e DECIMAL mantêm texto, inclusive a escala decimal. INT retorna um inteiro exato na faixa segura do JavaScript. BOOL retorna a string true ou false. JSON é desserializado. A coluna value mantém o texto bruto. | Não aceita NULL. |
| scope | "ParameterScope" | não | 'BOTH'::"ParameterScope" | — | INTERNAL | GLOBAL só aceita gravação sem loja; STORE exige storeId; BOTH aceita global e override. A leitura resolve tenantKey com fallback global independentemente deste discriminador. | Não aceita NULL. |
| groupId | integer | sim | — | — | INTERNAL | Grupo de apresentação da definição; não participa da resolução do valor efetivo. | Definição sem grupo de apresentação; listAll retorna group e groupName nulos. A exclusão do grupo também desfaz o vínculo por SET NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de ParameterDefinition

- **ParameterDefinition_code_key**: `CREATE UNIQUE INDEX "ParameterDefinition_code_key" ON public."ParameterDefinition" USING btree (code)`
- **ParameterDefinition_groupId_fkey**: `FOREIGN KEY ("groupId") REFERENCES "ParameterGroup"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **ParameterDefinition_pkey**: `CREATE UNIQUE INDEX "ParameterDefinition_pkey" ON public."ParameterDefinition" USING btree (id)`
- **ParameterDefinition_pkey**: `PRIMARY KEY (id)`

## public.ParameterGroup

Agrupamento de parâmetros da aplicação.

Responsável: **API de Configuração** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/configuration.json).

Agrupa definições para apresentação administrativa. A exclusão desfaz o vínculo opcional das definições; não remove seus valores configurados.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"ParameterGroup_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| code | text | não | — | — | INTERNAL | Código funcional usado nos contratos da aplicação. | Não aceita NULL. |
| name | text | não | — | — | INTERNAL | Nome de apresentação do registro. | Não aceita NULL. |
| description | text | sim | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |

### Chaves, restrições e índices de ParameterGroup

- **ParameterGroup_code_key**: `CREATE UNIQUE INDEX "ParameterGroup_code_key" ON public."ParameterGroup" USING btree (code)`
- **ParameterGroup_pkey**: `CREATE UNIQUE INDEX "ParameterGroup_pkey" ON public."ParameterGroup" USING btree (id)`
- **ParameterGroup_pkey**: `PRIMARY KEY (id)`

## public.ParameterValue

Texto configurado para uma definição, identificado pelo escopo GLOBAL ou STORE:<id>. Pode conter credenciais; não publicar valores.

Responsável: **API de Configuração** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/configuration.json).

A API grava por definição e chave de escopo, sem endpoint de exclusão. O vínculo impede a exclusão da loja. Na renumeração, o gatilho sincroniza a chave com o novo ID. Leituras ignoram pares inconsistentes e o PATCH recusa uma chave com vínculo divergente. A API mascara os códigos de SECRET_PARAMETER_CODES antes de responder. Reenviar a máscara preserva apenas um valor já existente no destino escolhido.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"ParameterValue_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| definitionId | integer | não | — | — | INTERNAL | Definição do parâmetro cujo valor está configurado. | Não aceita NULL. |
| storeId | integer | sim | — | — | INTERNAL | Loja do valor específico. Deve corresponder ao ID indicado em tenantKey. A referência acompanha a troca de ID da loja. A API administrativa aceita apenas IDs positivos. Revise vínculos antigos com IDs não positivos antes de renumerar a loja. | Valor global somente com tenantKey GLOBAL. Uma chave STORE:<id> sem vínculo pode ser resíduo de uma exclusão antiga. A leitura ignora esse registro. |
| tenantKey | text | não | — | — | INTERNAL | Chave GLOBAL ou STORE:<id>, única por definição. A resolução exige coerência com storeId. O gatilho parameter_store_key_on_renumber acompanha a atualização em cascata desse ID. | Não aceita NULL. |
| value | text | não | — | — | RESTRICTED | Texto obrigatório tratado conforme ParameterDefinition.type. Para JSON, o literal null é um valor configurado. JSON inválido ou INT sem representação inteira segura mantém o registro e sua origem até a correção explícita. DECIMAL conserva o texto original. A API valida o percentual de Secos na gravação e ao calcular a provisão. A coluna pode conter segredos. A máscara nas respostas não criptografa os dados. Não publicar conteúdo. | Não aceita NULL. |

### Chaves, restrições e índices de ParameterValue

- **ParameterValue_definitionId_fkey**: `FOREIGN KEY ("definitionId") REFERENCES "ParameterDefinition"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **ParameterValue_definitionId_tenantKey_key**: `CREATE UNIQUE INDEX "ParameterValue_definitionId_tenantKey_key" ON public."ParameterValue" USING btree ("definitionId", "tenantKey")`
- **ParameterValue_pkey**: `CREATE UNIQUE INDEX "ParameterValue_pkey" ON public."ParameterValue" USING btree (id)`
- **ParameterValue_pkey**: `PRIMARY KEY (id)`
- **ParameterValue_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **ParameterValue_storeId_idx**: `CREATE INDEX "ParameterValue_storeId_idx" ON public."ParameterValue" USING btree ("storeId")`

### Gatilhos de ParameterValue

- **parameter_store_key_on_renumber**: `CREATE TRIGGER parameter_store_key_on_renumber BEFORE UPDATE OF "storeId" ON public."ParameterValue" FOR EACH ROW WHEN ((old."storeId" <> new."storeId")) EXECUTE FUNCTION sync_parameter_store_key()`
