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

Responsável: **API de Configuração** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/configuration.json).

Mantido pelos serviços administrativos e notificações. Parâmetros e artefatos seguem seus escopos e fluxos de publicação; não presumir que podem ser recriados pelo seed.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"MobileAppRelease_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| platform | "MobileAppPlatform" | não | — | — | INTERNAL | Plataforma à qual pertence o dispositivo ou artefato distribuído. | Não aceita NULL. |
| versionName | text | não | — | — | INTERNAL | Versão semântica do aplicativo no artefato Android. | Não aceita NULL. |
| buildNumber | integer | não | — | — | INTERNAL | versionCode Android usado para comparar e ordenar atualizações. | Não aceita NULL. |
| storagePath | text | não | — | — | INTERNAL | Caminho relativo/chave do arquivo na raiz administrada; nunca contém os bytes do arquivo. | Não aceita NULL. |
| downloadFilename | text | não | — | — | INTERNAL | Nome sugerido ao cliente no download do artefato. | Não aceita NULL. |
| originalFilename | text | não | — | — | INTERNAL | Nome original do arquivo enviado à aplicação. | Não aceita NULL. |
| mimeType | text | não | — | — | INTERNAL | Tipo MIME do arquivo ou artefato. | Não aceita NULL. |
| fileSizeBytes | bigint | não | — | — | INTERNAL | Tamanho do arquivo em bytes. | Não aceita NULL. |
| sha256 | text | não | — | — | INTERNAL | Hash SHA-256 do conteúdo usado na verificação de integridade. | Não aceita NULL. |
| changelog | text | sim | — | — | INTERNAL | Descrição das alterações disponibilizadas na release. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| isPublished | boolean | não | false | — | INTERNAL | Indica disponibilidade pública no fluxo autorizado de distribuição do aplicativo. | Não aceita NULL. |
| isLatest | boolean | não | false | — | INTERNAL | Marca a release corrente dentro do produto/plataforma. | Não aceita NULL. |
| isRequired | boolean | não | false | — | INTERNAL | Indica atualização obrigatória segundo o contrato de distribuição. | Não aceita NULL. |
| publishedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante de publicação do recurso ou artefato. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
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

Notificação de negócio com título, mensagem e dados de navegação.

Responsável: **API de Configuração** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/configuration.json).

Mantido pelos serviços administrativos e notificações. Parâmetros e artefatos seguem seus escopos e fluxos de publicação; não presumir que podem ser recriados pelo seed.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"Notification_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| type | text | não | — | — | INTERNAL | Discriminador do tipo do recurso no respectivo domínio. | Não aceita NULL. |
| title | text | não | — | — | INTERNAL | Título apresentado no recurso, mensagem ou componente. | Não aceita NULL. |
| message | text | não | — | — | INTERNAL | Mensagem apresentada ao destinatário da notificação. | Não aceita NULL. |
| data | jsonb | sim | — | — | INTERNAL | Conteúdo estruturado do resultado ou contexto de navegação da notificação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |

### Chaves, restrições e índices de Notification

- **Notification_pkey**: `CREATE UNIQUE INDEX "Notification_pkey" ON public."Notification" USING btree (id)`
- **Notification_pkey**: `PRIMARY KEY (id)`

## public.NotificationRecipient

Destinatário da notificação e momento de leitura, sem duplicar seu conteúdo.

Responsável: **API de Configuração** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/configuration.json).

Mantido pelos serviços administrativos e notificações. Parâmetros e artefatos seguem seus escopos e fluxos de publicação; não presumir que podem ser recriados pelo seed.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"NotificationRecipient_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| notificationId | integer | não | — | — | INTERNAL | Notificação entregue ao destinatário. | Não aceita NULL. |
| userId | integer | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| readAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da confirmação de leitura pelo destinatário. | Destinatário ainda não confirmou a leitura. |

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

Mantido pelos serviços administrativos e notificações. Parâmetros e artefatos seguem seus escopos e fluxos de publicação; não presumir que podem ser recriados pelo seed.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"ParameterDefinition_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| code | text | não | — | — | INTERNAL | Código funcional usado nos contratos da aplicação. | Não aceita NULL. |
| description | text | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| type | "ParameterType" | não | 'STRING'::"ParameterType" | — | INTERNAL | Discriminador do tipo do recurso no respectivo domínio. | Não aceita NULL. |
| scope | "ParameterScope" | não | 'BOTH'::"ParameterScope" | — | INTERNAL | Escopo de configuração ou de sincronização no respectivo domínio. | Não aceita NULL. |
| groupId | integer | sim | — | — | INTERNAL | Grupo de parâmetros ou de análise ao qual pertence o registro; consulte a relação física. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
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

Mantido pelos serviços administrativos e notificações. Parâmetros e artefatos seguem seus escopos e fluxos de publicação; não presumir que podem ser recriados pelo seed.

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

Valor configurado de um parâmetro no escopo global/tenant/loja. Pode conter credenciais; não publicar valores.

Responsável: **API de Configuração** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/configuration.json).

Mantido pelos serviços administrativos e notificações. Parâmetros e artefatos seguem seus escopos e fluxos de publicação; não presumir que podem ser recriados pelo seed.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"ParameterValue_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| definitionId | integer | não | — | — | INTERNAL | Definição do parâmetro cujo valor está configurado. | Não aceita NULL. |
| storeId | integer | sim | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Escopo sem loja específica, conforme a regra da permissão ou do parâmetro; validar o escopo efetivo no serviço. |
| tenantKey | text | não | — | — | INTERNAL | Chave do tenant quando o parâmetro usa esse escopo. | Não aceita NULL. |
| value | text | não | — | — | RESTRICTED | Valor JSON do parâmetro definido por definitionId; pode armazenar configuração de integração e segredos. Não publicar conteúdo. | Não aceita NULL. |

### Chaves, restrições e índices de ParameterValue

- **ParameterValue_definitionId_fkey**: `FOREIGN KEY ("definitionId") REFERENCES "ParameterDefinition"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **ParameterValue_definitionId_tenantKey_key**: `CREATE UNIQUE INDEX "ParameterValue_definitionId_tenantKey_key" ON public."ParameterValue" USING btree ("definitionId", "tenantKey")`
- **ParameterValue_pkey**: `CREATE UNIQUE INDEX "ParameterValue_pkey" ON public."ParameterValue" USING btree (id)`
- **ParameterValue_pkey**: `PRIMARY KEY (id)`
- **ParameterValue_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **ParameterValue_storeId_idx**: `CREATE INDEX "ParameterValue_storeId_idx" ON public."ParameterValue" USING btree ("storeId")`
