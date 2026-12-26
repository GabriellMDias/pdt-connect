# Banco: identity

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [public.IntegrationSession](#publicintegrationsession)
- [public.MobileDevice](#publicmobiledevice)
- [public.MobileDeviceAuditEvent](#publicmobiledeviceauditevent)
- [public.MobileDeviceRefreshToken](#publicmobiledevicerefreshtoken)
- [public.MobileDeviceStore](#publicmobiledevicestore)
- [public.Permission](#publicpermission)
- [public.User](#publicuser)
- [public.UserPermission](#publicuserpermission)

## public.IntegrationSession

Troca de código PKCE por credencial de integração interna. Guarda hashes e prazos; não representa JWT da API.

Responsável: **API de Identidade e Dispositivos** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/identity.json).

Mantido pelos fluxos de identidade e autorização; preservar relações e trilhas ao revogar ou desativar. Não há expurgo automático geral definido para o domínio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| codeHash | text | não | — | — | RESTRICTED | Hash do código temporário de troca; o código original não é persistido. | Não aceita NULL. |
| accessTokenHash | text | sim | — | — | RESTRICTED | Hash do token de integração emitido; nunca publicar o token original. | Token de integração ainda não emitido para esta sessão. |
| clientId | text | não | — | — | INTERNAL | Identificador do cliente de integração autorizado. | Não aceita NULL. |
| redirectUri | text | não | — | — | INTERNAL | URI de retorno validada para o cliente no contrato de identidade. | Não aceita NULL. |
| codeChallenge | text | não | — | — | INTERNAL | Desafio PKCE S256 usado para validar o verificador na troca do código. | Não aceita NULL. |
| userId | integer | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| credentialVersion | integer | não | — | — | RESTRICTED | Versão da credencial usada para invalidar autorizações antigas. | Não aceita NULL. |
| codeExpiresAt | timestamp(3) without time zone | não | — | — | INTERNAL | Prazo final de validade do código temporário. | Não aceita NULL. |
| tokenExpiresAt | timestamp(3) without time zone | sim | — | — | RESTRICTED | Prazo final de validade da credencial ou token. | Prazo do token ainda não definido, antes da emissão. |
| consumedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante em que o código de uso único foi consumido. | Código ainda não consumido. |

### Chaves, restrições e índices de IntegrationSession

- **IntegrationSession_accessTokenHash_key**: `CREATE UNIQUE INDEX "IntegrationSession_accessTokenHash_key" ON public."IntegrationSession" USING btree ("accessTokenHash")`
- **IntegrationSession_codeExpiresAt_idx**: `CREATE INDEX "IntegrationSession_codeExpiresAt_idx" ON public."IntegrationSession" USING btree ("codeExpiresAt")`
- **IntegrationSession_codeHash_key**: `CREATE UNIQUE INDEX "IntegrationSession_codeHash_key" ON public."IntegrationSession" USING btree ("codeHash")`
- **IntegrationSession_pkey**: `CREATE UNIQUE INDEX "IntegrationSession_pkey" ON public."IntegrationSession" USING btree (id)`
- **IntegrationSession_pkey**: `PRIMARY KEY (id)`
- **IntegrationSession_tokenExpiresAt_idx**: `CREATE INDEX "IntegrationSession_tokenExpiresAt_idx" ON public."IntegrationSession" USING btree ("tokenExpiresAt")`
- **IntegrationSession_userId_fkey**: `FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE`

## public.MobileDevice

Instalações provisionadas do coletor, versão de credenciais e revisão da autorização. Revogação preserva histórico.

Responsável: **API de Identidade e Dispositivos** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/identity.json).

Mantido pelos fluxos de identidade e autorização; preservar relações e trilhas ao revogar ou desativar. Não há expurgo automático geral definido para o domínio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| installationId | uuid | não | — | — | INTERNAL | Identidade estável da instalação do aplicativo, independente da sessão do operador. | Não aceita NULL. |
| name | text | não | — | — | INTERNAL | Nome de apresentação do registro. | Não aceita NULL. |
| platform | text | não | — | — | INTERNAL | Plataforma à qual pertence o dispositivo ou artefato distribuído. | Não aceita NULL. |
| appVersion | text | sim | — | — | INTERNAL | Versão semântica informada pelo aplicativo instalado. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| deviceModel | text | sim | — | — | INTERNAL | Modelo do equipamento informado pelo dispositivo. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| status | "MobileDeviceStatus" | não | 'ACTIVE'::"MobileDeviceStatus" | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| provisionedByUserId | integer | sim | — | — | INTERNAL | Usuário que autorizou o provisionamento da instalação. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| lastSeenAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante do último contato reconhecido do dispositivo. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| lastSyncAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da última sincronização registrada. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| revokedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da revogação da credencial ou dispositivo. | A ação indicada por este campo ainda não ocorreu ou não foi registrada. |
| tokenVersion | integer | não | 1 | — | RESTRICTED | Revisão de token usada para invalidar credenciais anteriores. | Não aceita NULL. |
| authorizationRevision | integer | não | 1 | — | INTERNAL | Revisão da autorização usada para reconciliar escopos e eventos offline. | Não aceita NULL. |
| registrationKeyHash | text | sim | — | — | RESTRICTED | Hash da chave de registro usada no provisionamento; o valor original não é guardado. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| registrationSource | text | não | 'user'::text | — | INTERNAL | Origem do cadastro/provisionamento do dispositivo. | Não aceita NULL. |

### Chaves, restrições e índices de MobileDevice

- **MobileDevice_installationId_key**: `CREATE UNIQUE INDEX "MobileDevice_installationId_key" ON public."MobileDevice" USING btree ("installationId")`
- **MobileDevice_pkey**: `CREATE UNIQUE INDEX "MobileDevice_pkey" ON public."MobileDevice" USING btree (id)`
- **MobileDevice_pkey**: `PRIMARY KEY (id)`
- **MobileDevice_provisionedByUserId_fkey**: `FOREIGN KEY ("provisionedByUserId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **MobileDevice_registrationSource_status_idx**: `CREATE INDEX "MobileDevice_registrationSource_status_idx" ON public."MobileDevice" USING btree ("registrationSource", status)`
- **MobileDevice_status_updatedAt_idx**: `CREATE INDEX "MobileDevice_status_updatedAt_idx" ON public."MobileDevice" USING btree (status, "updatedAt")`

## public.MobileDeviceAuditEvent

Eventos administrativos de provisionamento e autorização dos dispositivos, com ator e detalhes.

Responsável: **API de Identidade e Dispositivos** · Classificação: **PERSONAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/identity.json).

Mantido pelos fluxos de identidade e autorização; preservar relações e trilhas ao revogar ou desativar. Não há expurgo automático geral definido para o domínio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| deviceId | uuid | não | — | — | INTERNAL | Dispositivo relacionado; a representação depende do contrato e da chave da tabela de destino. | Não aceita NULL. |
| actorUserId | integer | sim | — | — | PERSONAL | Usuário responsável pela ação administrativa; pode faltar em ações do sistema. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| eventType | text | não | — | — | INTERNAL | Discriminador do evento de negócio, autenticação ou auditoria. | Não aceita NULL. |
| details | jsonb | sim | — | — | INTERNAL | Detalhes estruturados do evento ou diagnóstico; revisar conteúdo antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |

### Chaves, restrições e índices de MobileDeviceAuditEvent

- **MobileDeviceAuditEvent_actorUserId_fkey**: `FOREIGN KEY ("actorUserId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **MobileDeviceAuditEvent_deviceId_createdAt_idx**: `CREATE INDEX "MobileDeviceAuditEvent_deviceId_createdAt_idx" ON public."MobileDeviceAuditEvent" USING btree ("deviceId", "createdAt")`
- **MobileDeviceAuditEvent_deviceId_fkey**: `FOREIGN KEY ("deviceId") REFERENCES "MobileDevice"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **MobileDeviceAuditEvent_eventType_createdAt_idx**: `CREATE INDEX "MobileDeviceAuditEvent_eventType_createdAt_idx" ON public."MobileDeviceAuditEvent" USING btree ("eventType", "createdAt")`
- **MobileDeviceAuditEvent_pkey**: `CREATE UNIQUE INDEX "MobileDeviceAuditEvent_pkey" ON public."MobileDeviceAuditEvent" USING btree (id)`
- **MobileDeviceAuditEvent_pkey**: `PRIMARY KEY (id)`

## public.MobileDeviceRefreshToken

Famílias de refresh tokens de dispositivo e rastreio de rotação, reutilização e revogação. Somente hashes.

Responsável: **API de Identidade e Dispositivos** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/identity.json).

Mantido pelos fluxos de identidade e autorização; preservar relações e trilhas ao revogar ou desativar. Não há expurgo automático geral definido para o domínio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| deviceId | uuid | não | — | — | INTERNAL | Dispositivo relacionado; a representação depende do contrato e da chave da tabela de destino. | Não aceita NULL. |
| tokenHash | text | não | — | — | RESTRICTED | Hash do refresh token; não contém o token original. | Não aceita NULL. |
| familyId | uuid | não | — | — | INTERNAL | Identificador da família de rotação de refresh tokens. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| expiresAt | timestamp(3) without time zone | não | — | — | INTERNAL | Prazo final de validade da credencial ou token. | Não aceita NULL. |
| rotatedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da rotação que substituiu o token. | A ação indicada por este campo ainda não ocorreu ou não foi registrada. |
| revokedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da revogação da credencial ou dispositivo. | A ação indicada por este campo ainda não ocorreu ou não foi registrada. |
| reusedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante em que foi detectada reutilização de um token já consumido. | A ação indicada por este campo ainda não ocorreu ou não foi registrada. |
| replacedByTokenId | uuid | sim | — | — | RESTRICTED | Token sucessor na cadeia de rotação. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |

### Chaves, restrições e índices de MobileDeviceRefreshToken

- **MobileDeviceRefreshToken_deviceId_expiresAt_idx**: `CREATE INDEX "MobileDeviceRefreshToken_deviceId_expiresAt_idx" ON public."MobileDeviceRefreshToken" USING btree ("deviceId", "expiresAt")`
- **MobileDeviceRefreshToken_deviceId_fkey**: `FOREIGN KEY ("deviceId") REFERENCES "MobileDevice"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **MobileDeviceRefreshToken_familyId_idx**: `CREATE INDEX "MobileDeviceRefreshToken_familyId_idx" ON public."MobileDeviceRefreshToken" USING btree ("familyId")`
- **MobileDeviceRefreshToken_pkey**: `CREATE UNIQUE INDEX "MobileDeviceRefreshToken_pkey" ON public."MobileDeviceRefreshToken" USING btree (id)`
- **MobileDeviceRefreshToken_pkey**: `PRIMARY KEY (id)`
- **MobileDeviceRefreshToken_tokenHash_key**: `CREATE UNIQUE INDEX "MobileDeviceRefreshToken_tokenHash_key" ON public."MobileDeviceRefreshToken" USING btree ("tokenHash")`

## public.MobileDeviceStore

Lojas autorizadas para cada dispositivo Mobile.

Responsável: **API de Identidade e Dispositivos** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/identity.json).

Mantido pelos fluxos de identidade e autorização; preservar relações e trilhas ao revogar ou desativar. Não há expurgo automático geral definido para o domínio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| deviceId | uuid | não | — | sim | INTERNAL | Dispositivo relacionado; a representação depende do contrato e da chave da tabela de destino. | Não aceita NULL. |
| storeId | integer | não | — | sim | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |

### Chaves, restrições e índices de MobileDeviceStore

- **MobileDeviceStore_deviceId_fkey**: `FOREIGN KEY ("deviceId") REFERENCES "MobileDevice"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **MobileDeviceStore_pkey**: `CREATE UNIQUE INDEX "MobileDeviceStore_pkey" ON public."MobileDeviceStore" USING btree ("deviceId", "storeId")`
- **MobileDeviceStore_pkey**: `PRIMARY KEY ("deviceId", "storeId")`
- **MobileDeviceStore_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **MobileDeviceStore_storeId_idx**: `CREATE INDEX "MobileDeviceStore_storeId_idx" ON public."MobileDeviceStore" USING btree ("storeId")`

## public.Permission

Catálogo de capacidades estáticas ou derivadas de publicações, incluindo escopo por loja.

Responsável: **API de Identidade e Dispositivos** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/identity.json).

Mantido pelos fluxos de identidade e autorização; preservar relações e trilhas ao revogar ou desativar. Não há expurgo automático geral definido para o domínio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"Permission_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| code | text | não | — | — | INTERNAL | Código funcional usado nos contratos da aplicação. | Não aceita NULL. |
| label | text | não | — | — | INTERNAL | Rótulo amigável usado na interface. | Não aceita NULL. |
| useStorePermission | boolean | não | false | — | INTERNAL | Indica se o editor de permissões oferece seleção de lojas para o código. Quando falso, vínculos por loja ainda podem existir em UserPermission e continuam distintos da concessão global. | Não aceita NULL. |
| groupPath | text | sim | — | — | INTERNAL | Caminho de agrupamento da permissão no catálogo administrativo. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| sourceType | "PermissionSourceType" | não | 'STATIC'::"PermissionSourceType" | — | INTERNAL | Tipo de origem usado para obter o valor ou identificar o proprietário dinâmico. | Não aceita NULL. |
| sourceId | uuid | sim | — | — | INTERNAL | Identidade do recurso que originou uma permissão dinâmica. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| active | boolean | não | true | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |

### Chaves, restrições e índices de Permission

- **Permission_active_sourceType_idx**: `CREATE INDEX "Permission_active_sourceType_idx" ON public."Permission" USING btree (active, "sourceType")`
- **Permission_code_key**: `CREATE UNIQUE INDEX "Permission_code_key" ON public."Permission" USING btree (code)`
- **Permission_pkey**: `CREATE UNIQUE INDEX "Permission_pkey" ON public."Permission" USING btree (id)`
- **Permission_pkey**: `PRIMARY KEY (id)`
- **Permission_sourceId_key**: `CREATE UNIQUE INDEX "Permission_sourceId_key" ON public."Permission" USING btree ("sourceId")`

## public.User

Usuários do PDT Connect, vínculo opcional com o VRMaster e política de acesso Mobile. Desativar preserva referências e auditoria.

Responsável: **API de Identidade e Dispositivos** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/identity.json).

Mantido pelos fluxos de identidade e autorização; preservar relações e trilhas ao revogar ou desativar. Não há expurgo automático geral definido para o domínio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"User_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| name | text | não | — | — | PERSONAL | Nome de apresentação do registro. | Não aceita NULL. |
| email | text | não | — | — | PERSONAL | Endereço de e-mail do usuário; dado pessoal. | Não aceita NULL. |
| password | text | não | — | — | RESTRICTED | Hash bcrypt da senha. A troca pela própria conta usa custo 10, confere a senha atual e não expõe texto ou hash na resposta serializada. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| notifyCostCenterType | boolean | não | false | — | INTERNAL | Preferência de notificação relacionada à configuração de tipos de rateio. | Não aceita NULL. |
| activeStatus | boolean | não | true | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| codigoUsuarioVrMaster | integer | sim | — | — | INTERNAL | Código correspondente do usuário no VRMaster. | Usuário sem vínculo VRMaster. O guard JWT comum recusa essa identidade enquanto o código estiver ausente; não representa o administrador de código zero. |
| recebeNotificacaoAcoesAgendadas | boolean | não | false | — | INTERNAL | Indica recebimento das notificações de ações agendadas. | Não aceita NULL. |
| mobileEnabled | boolean | não | true | — | INTERNAL | Habilita o usuário para autenticação e uso no Mobile. | Não aceita NULL. |
| credentialVersion | integer | não | 1 | — | RESTRICTED | Versão da credencial incrementada junto ao hash na troca de senha. O JWT comum de usuário não compara este contador, portanto o incremento não invalida esse token já emitido. | Não aceita NULL. |
| credentialUpdatedAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | RESTRICTED | Instante atualizado na mesma gravação do hash e da versão da credencial ao trocar a senha da própria conta. | Não aceita NULL. |
| identitySubject | uuid | não | gen_random_uuid() | — | INTERNAL | Identificador UUID estável do usuário para integrações, independente de e-mail/login. | Não aceita NULL. |

### Chaves, restrições e índices de User

- **User_codigoUsuarioVrMaster_key**: `CREATE UNIQUE INDEX "User_codigoUsuarioVrMaster_key" ON public."User" USING btree ("codigoUsuarioVrMaster")`
- **User_email_key**: `CREATE UNIQUE INDEX "User_email_key" ON public."User" USING btree (email)`
- **User_identitySubject_key**: `CREATE UNIQUE INDEX "User_identitySubject_key" ON public."User" USING btree ("identitySubject")`
- **User_pkey**: `CREATE UNIQUE INDEX "User_pkey" ON public."User" USING btree (id)`
- **User_pkey**: `PRIMARY KEY (id)`

## public.UserPermission

Concessão de uma permissão ao usuário, global ou limitada a uma loja.

Responsável: **API de Identidade e Dispositivos** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/identity.json).

A API coordena os lotes por usuário e escopo. Ao excluir a conta, bloqueia o usuário antes de remover suas concessões na mesma transação. O índice parcial limita cada código a uma concessão global por usuário e a chave composta limita a uma por loja. A troca do ID da loja atualiza o vínculo. Enquanto a concessão estiver vinculada a uma loja, o banco impede a exclusão dessa loja, inclusive se o código estiver inativo.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| userId | integer | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| permissionId | integer | não | — | — | INTERNAL | Permissão concedida ao usuário. | Não aceita NULL. |
| id | integer | não | nextval('"UserPermission_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| storeId | integer | sim | — | — | INTERNAL | Loja vinculada à concessão. A aplicação do escopo depende da operação autorizada. | Concessão global. Em registros anteriores à restrição de exclusão, o valor também pode resultar da remoção de uma loja. A coluna isolada não identifica a origem. |

### Chaves, restrições e índices de UserPermission

- **UserPermission_permissionId_fkey**: `FOREIGN KEY ("permissionId") REFERENCES "Permission"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **UserPermission_pkey**: `CREATE UNIQUE INDEX "UserPermission_pkey" ON public."UserPermission" USING btree (id)`
- **UserPermission_pkey**: `PRIMARY KEY (id)`
- **UserPermission_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **UserPermission_userId_fkey**: `FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **UserPermission_userId_permissionId_storeId_key**: `CREATE UNIQUE INDEX "UserPermission_userId_permissionId_storeId_key" ON public."UserPermission" USING btree ("userId", "permissionId", "storeId")`
- **user_perm_global_unique**: `CREATE UNIQUE INDEX user_perm_global_unique ON public."UserPermission" USING btree ("userId", "permissionId") WHERE ("storeId" IS NULL)`
