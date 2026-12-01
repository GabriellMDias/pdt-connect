# Banco: reports

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [public.Report](#publicreport)
- [public.ReportEmailDelivery](#publicreportemaildelivery)
- [public.ReportEmailSchedule](#publicreportemailschedule)
- [public.ReportEmailScheduleRecipient](#publicreportemailschedulerecipient)
- [public.ReportExecution](#publicreportexecution)
- [public.ReportLauncher](#publicreportlauncher)
- [public.ReportVersion](#publicreportversion)

## public.Report

Identidade estável do relatório, controle de acesso e ponteiros para versões rascunho/publicada.

Responsável: **API e Web de Relatórios** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/reports.json).

Mantido pelo Report Builder e pelos executores de relatório. Preservar versões publicadas, referências e trilhas das execuções; não há TTL geral de histórico definido.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| key | text | não | — | — | INTERNAL | Chave lógica estável usada para identificar a configuração. | Não aceita NULL. |
| name | text | não | — | — | INTERNAL | Nome de apresentação do registro. | Não aceita NULL. |
| description | text | sim | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| dataSource | "DataDictionarySource" | não | — | — | INTERNAL | Fonte de consulta selecionada para o relatório, dashboard ou componente. | Não aceita NULL. |
| active | boolean | não | true | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| controlAccess | boolean | não | false | — | INTERNAL | Habilita exigência de permissão específica para acessar a publicação. | Não aceita NULL. |
| permissionCode | text | sim | — | — | INTERNAL | Código funcional exigido para acesso ao recurso. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| draftVersionId | uuid | sim | — | — | INTERNAL | Versão atualmente editável do relatório. | Nenhuma versão rascunho associada ao relatório. |
| publishedVersionId | uuid | sim | — | — | INTERNAL | Versão vigente disponibilizada para execução pelos consumidores. | Nenhuma versão publicada associada ao relatório. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de Report

- **Report_active_name_idx**: `CREATE INDEX "Report_active_name_idx" ON public."Report" USING btree (active, name)`
- **Report_draftVersionId_fkey**: `FOREIGN KEY ("draftVersionId") REFERENCES "ReportVersion"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **Report_draftVersionId_key**: `CREATE UNIQUE INDEX "Report_draftVersionId_key" ON public."Report" USING btree ("draftVersionId")`
- **Report_key_key**: `CREATE UNIQUE INDEX "Report_key_key" ON public."Report" USING btree (key)`
- **Report_permissionCode_key**: `CREATE UNIQUE INDEX "Report_permissionCode_key" ON public."Report" USING btree ("permissionCode")`
- **Report_pkey**: `CREATE UNIQUE INDEX "Report_pkey" ON public."Report" USING btree (id)`
- **Report_pkey**: `PRIMARY KEY (id)`
- **Report_publishedVersionId_fkey**: `FOREIGN KEY ("publishedVersionId") REFERENCES "ReportVersion"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **Report_publishedVersionId_key**: `CREATE UNIQUE INDEX "Report_publishedVersionId_key" ON public."Report" USING btree ("publishedVersionId")`

## public.ReportEmailDelivery

Tentativa de entrega de relatório por e-mail, com chave de idempotência, destinatários resolvidos e resultado.

Responsável: **API e Web de Relatórios** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/reports.json).

Mantido pelo Report Builder e pelos executores de relatório. Preservar versões publicadas, referências e trilhas das execuções; não há TTL geral de histórico definido.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| scheduleId | uuid | não | — | — | INTERNAL | Agenda de envio à qual pertence o destinatário ou entrega. | Não aceita NULL. |
| codeJobRunId | integer | sim | — | — | INTERNAL | Execução da ação de código que originou o processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| reportVersionId | uuid | sim | — | — | INTERNAL | Versão exata do relatório usada na execução ou entrega. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| reportExecutionId | uuid | sim | — | — | INTERNAL | Execução do relatório que produziu a saída da entrega. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| idempotencyKey | text | não | — | — | INTERNAL | Chave que impede repetir a mesma entrega lógica em retries. | Não aceita NULL. |
| status | "ReportEmailDeliveryStatus" | não | 'RUNNING'::"ReportEmailDeliveryStatus" | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| errorCategory | "ReportEmailErrorCategory" | sim | — | — | INTERNAL | Categoria da falha usada na decisão de retry e diagnóstico. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| errorMessage | text | sim | — | — | INTERNAL | Mensagem diagnóstica da falha; pode conter contexto operacional e requer revisão antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| attemptCount | integer | não | 1 | — | INTERNAL | Número de tentativas de execução ou transmissão já registradas. | Não aceita NULL. |
| resolvedParameters | jsonb | não | — | — | RESTRICTED | Parâmetros efetivamente resolvidos para a execução agendada. | Não aceita NULL. |
| recipientUserIds | integer[] | não | — | — | PERSONAL | IDs dos usuários destinatários resolvidos no momento do envio. | Não aceita NULL. |
| recipientEmails | text[] | não | — | — | RESTRICTED | Endereços de e-mail resolvidos no momento do envio; dados pessoais. | Não aceita NULL. |
| startedAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de início do processamento. | Não aceita NULL. |
| finishedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante de término do processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| durationMs | integer | sim | — | — | INTERNAL | Duração do processamento em milissegundos. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |

### Chaves, restrições e índices de ReportEmailDelivery

- **ReportEmailDelivery_codeJobRunId_idx**: `CREATE INDEX "ReportEmailDelivery_codeJobRunId_idx" ON public."ReportEmailDelivery" USING btree ("codeJobRunId")`
- **ReportEmailDelivery_idempotencyKey_key**: `CREATE UNIQUE INDEX "ReportEmailDelivery_idempotencyKey_key" ON public."ReportEmailDelivery" USING btree ("idempotencyKey")`
- **ReportEmailDelivery_pkey**: `CREATE UNIQUE INDEX "ReportEmailDelivery_pkey" ON public."ReportEmailDelivery" USING btree (id)`
- **ReportEmailDelivery_pkey**: `PRIMARY KEY (id)`
- **ReportEmailDelivery_reportVersionId_fkey**: `FOREIGN KEY ("reportVersionId") REFERENCES "ReportVersion"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **ReportEmailDelivery_scheduleId_fkey**: `FOREIGN KEY ("scheduleId") REFERENCES "ReportEmailSchedule"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **ReportEmailDelivery_scheduleId_startedAt_idx**: `CREATE INDEX "ReportEmailDelivery_scheduleId_startedAt_idx" ON public."ReportEmailDelivery" USING btree ("scheduleId", "startedAt")`
- **ReportEmailDelivery_status_startedAt_idx**: `CREATE INDEX "ReportEmailDelivery_status_startedAt_idx" ON public."ReportEmailDelivery" USING btree (status, "startedAt")`

## public.ReportEmailSchedule

Agenda de envio de relatório vinculada ao CodeJob, parâmetros, formato e modelos de assunto/corpo.

Responsável: **API e Web de Relatórios** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/reports.json).

Mantido pelo Report Builder e pelos executores de relatório. Preservar versões publicadas, referências e trilhas das execuções; não há TTL geral de histórico definido.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| codeJobId | integer | não | — | — | INTERNAL | Ação/job ao qual pertence a configuração ou execução; consulte o tipo e a relação física. | Não aceita NULL. |
| reportId | uuid | não | — | — | INTERNAL | Identidade estável do relatório, independente de sua versão. | Não aceita NULL. |
| format | "ReportEmailFormat" | não | 'PDF'::"ReportEmailFormat" | — | INTERNAL | Formato de apresentação ou exportação configurado. | Não aceita NULL. |
| parameterValues | jsonb | não | — | — | INTERNAL | Valores configurados para os parâmetros do relatório agendado. | Não aceita NULL. |
| subjectTemplate | text | não | — | — | INTERNAL | Modelo do assunto da mensagem de e-mail. | Não aceita NULL. |
| bodyTemplate | text | não | — | — | INTERNAL | Modelo do corpo da mensagem de e-mail. | Não aceita NULL. |
| createdByUserId | integer | sim | — | — | INTERNAL | Usuário que criou a configuração, versão ou artefato. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de ReportEmailSchedule

- **ReportEmailSchedule_codeJobId_fkey**: `FOREIGN KEY ("codeJobId") REFERENCES "CodeJob"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **ReportEmailSchedule_codeJobId_key**: `CREATE UNIQUE INDEX "ReportEmailSchedule_codeJobId_key" ON public."ReportEmailSchedule" USING btree ("codeJobId")`
- **ReportEmailSchedule_createdByUserId_fkey**: `FOREIGN KEY ("createdByUserId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **ReportEmailSchedule_createdByUserId_idx**: `CREATE INDEX "ReportEmailSchedule_createdByUserId_idx" ON public."ReportEmailSchedule" USING btree ("createdByUserId")`
- **ReportEmailSchedule_pkey**: `CREATE UNIQUE INDEX "ReportEmailSchedule_pkey" ON public."ReportEmailSchedule" USING btree (id)`
- **ReportEmailSchedule_pkey**: `PRIMARY KEY (id)`
- **ReportEmailSchedule_reportId_fkey**: `FOREIGN KEY ("reportId") REFERENCES "Report"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **ReportEmailSchedule_reportId_idx**: `CREATE INDEX "ReportEmailSchedule_reportId_idx" ON public."ReportEmailSchedule" USING btree ("reportId")`

## public.ReportEmailScheduleRecipient

Usuário destinatário configurado para uma agenda de envio.

Responsável: **API e Web de Relatórios** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/reports.json).

Mantido pelo Report Builder e pelos executores de relatório. Preservar versões publicadas, referências e trilhas das execuções; não há TTL geral de histórico definido.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| scheduleId | uuid | não | — | sim | INTERNAL | Agenda de envio à qual pertence o destinatário ou entrega. | Não aceita NULL. |
| userId | integer | não | — | sim | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |

### Chaves, restrições e índices de ReportEmailScheduleRecipient

- **ReportEmailScheduleRecipient_pkey**: `CREATE UNIQUE INDEX "ReportEmailScheduleRecipient_pkey" ON public."ReportEmailScheduleRecipient" USING btree ("scheduleId", "userId")`
- **ReportEmailScheduleRecipient_pkey**: `PRIMARY KEY ("scheduleId", "userId")`
- **ReportEmailScheduleRecipient_scheduleId_fkey**: `FOREIGN KEY ("scheduleId") REFERENCES "ReportEmailSchedule"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **ReportEmailScheduleRecipient_userId_fkey**: `FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **ReportEmailScheduleRecipient_userId_idx**: `CREATE INDEX "ReportEmailScheduleRecipient_userId_idx" ON public."ReportEmailScheduleRecipient" USING btree ("userId")`

## public.ReportExecution

Registro da execução de relatório, parâmetros resolvidos, resultado e erro; não guarda o arquivo exportado.

Responsável: **API e Web de Relatórios** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/reports.json).

Mantido pelo Report Builder e pelos executores de relatório. Preservar versões publicadas, referências e trilhas das execuções; não há TTL geral de histórico definido.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | gen_random_uuid() | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| reportId | uuid | não | — | — | INTERNAL | Identidade estável do relatório, independente de sua versão. | Não aceita NULL. |
| reportVersionId | uuid | não | — | — | INTERNAL | Versão exata do relatório usada na execução ou entrega. | Não aceita NULL. |
| userId | integer | sim | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| source | "DataDictionarySource" | não | — | — | INTERNAL | Origem dos dados, da configuração ou do disparo; valores pertencem ao domínio da tabela. | Não aceita NULL. |
| parameters | jsonb | não | — | — | RESTRICTED | Contrato ou valores de parâmetros do recurso/execução; revisar dados sensíveis antes de compartilhar. | Não aceita NULL. |
| outputType | "ReportOutputType" | não | — | — | INTERNAL | Tipo de saída solicitado na execução do relatório. | Não aceita NULL. |
| status | "ReportExecutionStatus" | não | 'RUNNING'::"ReportExecutionStatus" | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| startedAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de início do processamento. | Não aceita NULL. |
| finishedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante de término do processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| durationMs | integer | sim | — | — | INTERNAL | Duração do processamento em milissegundos. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| rowCount | integer | sim | — | — | INTERNAL | Quantidade de linhas retornadas ou processadas. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| errorCode | text | sim | — | — | INTERNAL | Código estável da falha para tratamento e diagnóstico. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| errorMessage | text | sim | — | — | INTERNAL | Mensagem diagnóstica da falha; pode conter contexto operacional e requer revisão antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |

### Chaves, restrições e índices de ReportExecution

- **ReportExecution_pkey**: `CREATE UNIQUE INDEX "ReportExecution_pkey" ON public."ReportExecution" USING btree (id)`
- **ReportExecution_pkey**: `PRIMARY KEY (id)`
- **ReportExecution_reportId_fkey**: `FOREIGN KEY ("reportId") REFERENCES "Report"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **ReportExecution_reportId_startedAt_idx**: `CREATE INDEX "ReportExecution_reportId_startedAt_idx" ON public."ReportExecution" USING btree ("reportId", "startedAt")`
- **ReportExecution_reportVersionId_fkey**: `FOREIGN KEY ("reportVersionId") REFERENCES "ReportVersion"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **ReportExecution_reportVersionId_idx**: `CREATE INDEX "ReportExecution_reportVersionId_idx" ON public."ReportExecution" USING btree ("reportVersionId")`
- **ReportExecution_status_startedAt_idx**: `CREATE INDEX "ReportExecution_status_startedAt_idx" ON public."ReportExecution" USING btree (status, "startedAt")`
- **ReportExecution_userId_fkey**: `FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **ReportExecution_userId_startedAt_idx**: `CREATE INDEX "ReportExecution_userId_startedAt_idx" ON public."ReportExecution" USING btree ("userId", "startedAt")`

## public.ReportLauncher

Atalho de menu para relatório, ordem, ícone e valores predefinidos de parâmetros.

Responsável: **API e Web de Relatórios** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/reports.json).

Mantido pelo Report Builder e pelos executores de relatório. Preservar versões publicadas, referências e trilhas das execuções; não há TTL geral de histórico definido.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | gen_random_uuid() | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| launcherKey | text | não | — | — | INTERNAL | Chave estável do atalho de relatório no menu. | Não aceita NULL. |
| reportId | uuid | não | — | — | INTERNAL | Identidade estável do relatório, independente de sua versão. | Não aceita NULL. |
| parentMenuKey | text | não | — | — | INTERNAL | Chave da seção pai do atalho ou agrupamento do menu. | Não aceita NULL. |
| label | text | não | — | — | INTERNAL | Rótulo amigável usado na interface. | Não aceita NULL. |
| description | text | sim | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| iconKey | text | sim | — | — | INTERNAL | Identificador do ícone previsto pelo catálogo da interface. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| sortOrder | integer | não | 0 | — | INTERNAL | Ordem de apresentação ou processamento dentro do agrupamento pai. | Não aceita NULL. |
| active | boolean | não | true | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| parameterPreset | jsonb | sim | — | — | INTERNAL | Valores predefinidos dos parâmetros usados ao abrir o atalho. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| keywords | text[] | não | ARRAY[]::text[] | — | INTERNAL | Palavras auxiliares para localizar o atalho na busca. | Não aceita NULL. |

### Chaves, restrições e índices de ReportLauncher

- **ReportLauncher_launcherKey_key**: `CREATE UNIQUE INDEX "ReportLauncher_launcherKey_key" ON public."ReportLauncher" USING btree ("launcherKey")`
- **ReportLauncher_parentMenuKey_active_sortOrder_idx**: `CREATE INDEX "ReportLauncher_parentMenuKey_active_sortOrder_idx" ON public."ReportLauncher" USING btree ("parentMenuKey", active, "sortOrder")`
- **ReportLauncher_pkey**: `CREATE UNIQUE INDEX "ReportLauncher_pkey" ON public."ReportLauncher" USING btree (id)`
- **ReportLauncher_pkey**: `PRIMARY KEY (id)`
- **ReportLauncher_reportId_active_idx**: `CREATE INDEX "ReportLauncher_reportId_active_idx" ON public."ReportLauncher" USING btree ("reportId", active)`
- **ReportLauncher_reportId_fkey**: `FOREIGN KEY ("reportId") REFERENCES "Report"(id) ON UPDATE CASCADE ON DELETE CASCADE`

## public.ReportVersion

Versão do relatório com SQL, parâmetros e layout declarativo; a publicação fixa o contrato executado.

Responsável: **API e Web de Relatórios** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/reports.json).

Mantido pelo Report Builder e pelos executores de relatório. Preservar versões publicadas, referências e trilhas das execuções; não há TTL geral de histórico definido.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| reportId | uuid | não | — | — | INTERNAL | Identidade estável do relatório, independente de sua versão. | Não aceita NULL. |
| version | integer | não | — | — | INTERNAL | Número da versão funcional do recurso. | Não aceita NULL. |
| status | "ReportVersionStatus" | não | 'DRAFT'::"ReportVersionStatus" | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| schemaVersion | integer | não | 1 | — | INTERNAL | Versão do formato do documento, evento ou layout serializado. | Não aceita NULL. |
| revision | integer | não | 1 | — | INTERNAL | Revisão usada para detectar alteração concorrente ou identificar um snapshot. | Não aceita NULL. |
| sqlText | text | não | ''::text | — | RESTRICTED | Consulta ou script SQL configurado; pode revelar estrutura de integração e exige acesso restrito. | Não aceita NULL. |
| pageConfig | jsonb | não | — | — | INTERNAL | Configuração declarativa de página e impressão do relatório. | Não aceita NULL. |
| layout | jsonb | não | — | — | INTERNAL | Árvore declarativa de elementos e posições do relatório. | Não aceita NULL. |
| parameters | jsonb | não | — | — | RESTRICTED | Contrato ou valores de parâmetros do recurso/execução; revisar dados sensíveis antes de compartilhar. | Não aceita NULL. |
| fields | jsonb | não | — | — | INTERNAL | Definições de campos disponibilizados pelo componente ou relatório. | Não aceita NULL. |
| variables | jsonb | não | — | — | INTERNAL | Definições de variáveis e agregações do relatório. | Não aceita NULL. |
| groups | jsonb | não | — | — | INTERNAL | Definições de agrupamento e respectivas bandas do relatório. | Não aceita NULL. |
| checksum | text | sim | — | — | INTERNAL | Resumo criptográfico usado para detectar alteração de conteúdo. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| publishedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante de publicação do recurso ou artefato. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |

### Chaves, restrições e índices de ReportVersion

- **ReportVersion_pkey**: `CREATE UNIQUE INDEX "ReportVersion_pkey" ON public."ReportVersion" USING btree (id)`
- **ReportVersion_pkey**: `PRIMARY KEY (id)`
- **ReportVersion_reportId_fkey**: `FOREIGN KEY ("reportId") REFERENCES "Report"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **ReportVersion_reportId_status_idx**: `CREATE INDEX "ReportVersion_reportId_status_idx" ON public."ReportVersion" USING btree ("reportId", status)`
- **ReportVersion_reportId_version_key**: `CREATE UNIQUE INDEX "ReportVersion_reportId_version_key" ON public."ReportVersion" USING btree ("reportId", version)`
