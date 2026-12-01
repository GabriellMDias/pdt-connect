# Banco: analysis

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [public.AnalysisField](#publicanalysisfield)
- [public.AnalysisResult](#publicanalysisresult)
- [public.AnalysisType](#publicanalysistype)
- [public.ArquivoAnalise](#publicarquivoanalise)
- [public.SpedAnalysisGroup](#publicspedanalysisgroup)
- [public.SpedAnalysisGroupAuditLog](#publicspedanalysisgroupauditlog)
- [public.SpedRule](#publicspedrule)
- [public.SpedRuleAuditLog](#publicspedruleauditlog)
- [public.SpedRuleException](#publicspedruleexception)
- [public.SpedRuleExecution](#publicspedruleexecution)
- [public.SpedRuleTestRun](#publicspedruletestrun)
- [public.SpedRuleVersion](#publicspedruleversion)
- [public.StatusAnalise](#publicstatusanalise)

## public.AnalysisField

Definição dos campos tipados de um tipo de análise e sua ordem de apresentação.

Responsável: **API de Análise e SPED** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/analysis.json).

Mantido pela importação de arquivos, motor de análises e versionamento de regras. Preservar versões e auditoria; arquivos seguem armazenamento central.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"AnalysisField_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| analysisTypeId | integer | não | — | — | INTERNAL | Tipo de análise ao qual pertence o campo, resultado ou regra. | Não aceita NULL. |
| key | text | não | — | — | INTERNAL | Chave lógica estável usada para identificar a configuração. | Não aceita NULL. |
| label | text | não | — | — | INTERNAL | Rótulo amigável usado na interface. | Não aceita NULL. |
| dataType | "AnalysisDataType" | não | — | — | INTERNAL | Tipo lógico do campo do resultado de análise. | Não aceita NULL. |
| nullable | boolean | não | false | — | INTERNAL | Indica se o campo descrito aceita ausência de valor. | Não aceita NULL. |
| order | integer | não | 0 | — | INTERNAL | Ordem de apresentação ou processamento dentro do agrupamento pai. | Não aceita NULL. |
| isArray | boolean | não | false | — | INTERNAL | Indica que o campo admite uma coleção de valores. | Não aceita NULL. |

### Chaves, restrições e índices de AnalysisField

- **AnalysisField_analysisTypeId_fkey**: `FOREIGN KEY ("analysisTypeId") REFERENCES "AnalysisType"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **AnalysisField_analysisTypeId_key_key**: `CREATE UNIQUE INDEX "AnalysisField_analysisTypeId_key_key" ON public."AnalysisField" USING btree ("analysisTypeId", key)`
- **AnalysisField_pkey**: `CREATE UNIQUE INDEX "AnalysisField_pkey" ON public."AnalysisField" USING btree (id)`
- **AnalysisField_pkey**: `PRIMARY KEY (id)`

## public.AnalysisResult

Resultado calculado por tipo, loja, bucket e granularidade, associado ao arquivo quando aplicável.

Responsável: **API de Análise e SPED** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/analysis.json).

Mantido pela importação de arquivos, motor de análises e versionamento de regras. Preservar versões e auditoria; arquivos seguem armazenamento central.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | bigint | não | nextval('"AnalysisResult_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| analysisTypeId | integer | não | — | — | INTERNAL | Tipo de análise ao qual pertence o campo, resultado ou regra. | Não aceita NULL. |
| storeId | integer | sim | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| bucket | timestamp(3) without time zone | não | — | — | INTERNAL | Chave do agrupamento temporal ou funcional do resultado calculado. | Não aceita NULL. |
| granularity | "AnalysisGranularity" | não | — | — | INTERNAL | Granularidade temporal/funcional usada para consolidar os resultados. | Não aceita NULL. |
| data | jsonb | não | — | — | INTERNAL | Conteúdo estruturado do resultado ou contexto de navegação da notificação. | Não aceita NULL. |
| sourceStart | timestamp(3) without time zone | sim | — | — | INTERNAL | Limites do intervalo da origem usado no cálculo do resultado. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| sourceEnd | timestamp(3) without time zone | sim | — | — | INTERNAL | Limites do intervalo da origem usado no cálculo do resultado. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| computedAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante em que o resultado foi calculado. | Não aceita NULL. |
| checksum | text | sim | — | — | INTERNAL | Resumo criptográfico usado para detectar alteração de conteúdo. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| arquivoAnaliseId | integer | sim | — | — | INTERNAL | Arquivo importado que originou a análise, execução ou teste. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |

### Chaves, restrições e índices de AnalysisResult

- **AnalysisResult_analysisTypeId_bucket_granularity_idx**: `CREATE INDEX "AnalysisResult_analysisTypeId_bucket_granularity_idx" ON public."AnalysisResult" USING btree ("analysisTypeId", bucket, granularity)`
- **AnalysisResult_analysisTypeId_fkey**: `FOREIGN KEY ("analysisTypeId") REFERENCES "AnalysisType"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **AnalysisResult_arquivoAnaliseId_fkey**: `FOREIGN KEY ("arquivoAnaliseId") REFERENCES "ArquivoAnalise"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **AnalysisResult_arquivoAnaliseId_idx**: `CREATE INDEX "AnalysisResult_arquivoAnaliseId_idx" ON public."AnalysisResult" USING btree ("arquivoAnaliseId")`
- **AnalysisResult_pkey**: `CREATE UNIQUE INDEX "AnalysisResult_pkey" ON public."AnalysisResult" USING btree (id)`
- **AnalysisResult_pkey**: `PRIMARY KEY (id)`
- **AnalysisResult_storeId_bucket_granularity_idx**: `CREATE INDEX "AnalysisResult_storeId_bucket_granularity_idx" ON public."AnalysisResult" USING btree ("storeId", bucket, granularity)`
- **AnalysisResult_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **analysis_result_unique_stock**: `CREATE UNIQUE INDEX analysis_result_unique_stock ON public."AnalysisResult" USING btree ("analysisTypeId", "storeId", bucket, granularity) WHERE ("arquivoAnaliseId" IS NULL)`

## public.AnalysisType

Tipos de análise e seu agrupamento funcional.

Responsável: **API de Análise e SPED** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/analysis.json).

Mantido pela importação de arquivos, motor de análises e versionamento de regras. Preservar versões e auditoria; arquivos seguem armazenamento central.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"AnalysisType_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| code | text | não | — | — | INTERNAL | Código funcional usado nos contratos da aplicação. | Não aceita NULL. |
| description | text | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| active | boolean | não | true | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| groupName | text | não | ''::text | — | INTERNAL | Agrupamento funcional do tipo de análise. | Não aceita NULL. |

### Chaves, restrições e índices de AnalysisType

- **AnalysisType_code_key**: `CREATE UNIQUE INDEX "AnalysisType_code_key" ON public."AnalysisType" USING btree (code)`
- **AnalysisType_pkey**: `CREATE UNIQUE INDEX "AnalysisType_pkey" ON public."AnalysisType" USING btree (id)`
- **AnalysisType_pkey**: `PRIMARY KEY (id)`

## public.ArquivoAnalise

Arquivo importado para análise, referência temporal, loja, estado e metadados do arquivo armazenado.

Responsável: **API de Análise e SPED** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/analysis.json).

Mantido pela importação de arquivos, motor de análises e versionamento de regras. Preservar versões e auditoria; arquivos seguem armazenamento central.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"ArquivoAnalise_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| dataImportacao | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante da importação do arquivo para análise. | Não aceita NULL. |
| mesRef | timestamp(3) without time zone | não | — | — | INTERNAL | Mês de competência da análise ou consolidação. | Não aceita NULL. |
| arquivoNome | text | não | — | — | INTERNAL | Nome original do arquivo recebido. | Não aceita NULL. |
| userId | integer | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| statusAnaliseId | integer | não | — | — | INTERNAL | Estado de processamento do arquivo de análise. | Não aceita NULL. |
| storeId | integer | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| arquivoNomeArmazenado | text | sim | — | — | INTERNAL | Nome do arquivo no armazenamento administrado pela aplicação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| caminhoRelativo | text | sim | — | — | INTERNAL | Caminho relativo à raiz de armazenamento; não é caminho absoluto do servidor. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| tamanhoBytes | integer | sim | — | — | INTERNAL | Tamanho do arquivo em bytes. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| mimeType | text | sim | — | — | INTERNAL | Tipo MIME do arquivo ou artefato. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| hashSha256 | text | sim | — | — | RESTRICTED | Hash SHA-256 do conteúdo usado na verificação de integridade. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |

### Chaves, restrições e índices de ArquivoAnalise

- **ArquivoAnalise_pkey**: `CREATE UNIQUE INDEX "ArquivoAnalise_pkey" ON public."ArquivoAnalise" USING btree (id)`
- **ArquivoAnalise_pkey**: `PRIMARY KEY (id)`
- **ArquivoAnalise_statusAnaliseId_fkey**: `FOREIGN KEY ("statusAnaliseId") REFERENCES "StatusAnalise"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **ArquivoAnalise_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **ArquivoAnalise_userId_fkey**: `FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE RESTRICT`

## public.SpedAnalysisGroup

Agrupamento operacional de análises/regras SPED com ordenação e exclusão lógica.

Responsável: **API de Análise e SPED** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/analysis.json).

Mantido pela importação de arquivos, motor de análises e versionamento de regras. Preservar versões e auditoria; arquivos seguem armazenamento central.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"SpedAnalysisGroup_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| code | text | não | — | — | INTERNAL | Código funcional usado nos contratos da aplicação. | Não aceita NULL. |
| name | text | não | — | — | INTERNAL | Nome de apresentação do registro. | Não aceita NULL. |
| description | text | sim | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| active | boolean | não | true | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| sortOrder | integer | não | 0 | — | INTERNAL | Ordem de apresentação ou processamento dentro do agrupamento pai. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| deletedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da exclusão lógica; ausente enquanto o registro não foi excluído. | A ação indicada por este campo ainda não ocorreu ou não foi registrada. |

### Chaves, restrições e índices de SpedAnalysisGroup

- **SpedAnalysisGroup_active_sortOrder_idx**: `CREATE INDEX "SpedAnalysisGroup_active_sortOrder_idx" ON public."SpedAnalysisGroup" USING btree (active, "sortOrder")`
- **SpedAnalysisGroup_code_key**: `CREATE UNIQUE INDEX "SpedAnalysisGroup_code_key" ON public."SpedAnalysisGroup" USING btree (code)`
- **SpedAnalysisGroup_deletedAt_idx**: `CREATE INDEX "SpedAnalysisGroup_deletedAt_idx" ON public."SpedAnalysisGroup" USING btree ("deletedAt")`
- **SpedAnalysisGroup_pkey**: `CREATE UNIQUE INDEX "SpedAnalysisGroup_pkey" ON public."SpedAnalysisGroup" USING btree (id)`
- **SpedAnalysisGroup_pkey**: `PRIMARY KEY (id)`

## public.SpedAnalysisGroupAuditLog

Trilha de manutenção dos grupos SPED, com autor, motivo e estados anterior/posterior.

Responsável: **API de Análise e SPED** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/analysis.json).

Mantido pela importação de arquivos, motor de análises e versionamento de regras. Preservar versões e auditoria; arquivos seguem armazenamento central.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | bigint | não | nextval('"SpedAnalysisGroupAuditLog_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| groupId | integer | sim | — | — | INTERNAL | Grupo de parâmetros ou de análise ao qual pertence o registro; consulte a relação física. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| action | text | não | — | — | INTERNAL | Ação auditada sobre a regra ou grupo. | Não aceita NULL. |
| before | jsonb | sim | — | — | INTERNAL | Fotografia estruturada anterior/posterior à ação auditada; revisar conteúdo antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| after | jsonb | sim | — | — | INTERNAL | Fotografia estruturada anterior/posterior à ação auditada; revisar conteúdo antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| reason | text | sim | — | — | INTERNAL | Motivo da ação, execução ou disparo no contexto da tabela. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| userId | integer | sim | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |

### Chaves, restrições e índices de SpedAnalysisGroupAuditLog

- **SpedAnalysisGroupAuditLog_groupId_createdAt_idx**: `CREATE INDEX "SpedAnalysisGroupAuditLog_groupId_createdAt_idx" ON public."SpedAnalysisGroupAuditLog" USING btree ("groupId", "createdAt")`
- **SpedAnalysisGroupAuditLog_groupId_fkey**: `FOREIGN KEY ("groupId") REFERENCES "SpedAnalysisGroup"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **SpedAnalysisGroupAuditLog_pkey**: `CREATE UNIQUE INDEX "SpedAnalysisGroupAuditLog_pkey" ON public."SpedAnalysisGroupAuditLog" USING btree (id)`
- **SpedAnalysisGroupAuditLog_pkey**: `PRIMARY KEY (id)`
- **SpedAnalysisGroupAuditLog_userId_createdAt_idx**: `CREATE INDEX "SpedAnalysisGroupAuditLog_userId_createdAt_idx" ON public."SpedAnalysisGroupAuditLog" USING btree ("userId", "createdAt")`
- **SpedAnalysisGroupAuditLog_userId_fkey**: `FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`

## public.SpedRule

Identidade de regra SPED, prioridade, severidade e ponteiro para versão vigente; exclusão lógica preserva histórico.

Responsável: **API de Análise e SPED** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/analysis.json).

Mantido pela importação de arquivos, motor de análises e versionamento de regras. Preservar versões e auditoria; arquivos seguem armazenamento central.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"SpedRule_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| analysisTypeId | integer | sim | — | — | INTERNAL | Tipo de análise ao qual pertence o campo, resultado ou regra. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| currentVersionId | integer | sim | — | — | INTERNAL | Versão vigente da regra SPED. | Nenhuma versão vigente associada à regra. |
| code | text | não | — | — | INTERNAL | Código funcional usado nos contratos da aplicação. | Não aceita NULL. |
| name | text | não | — | — | INTERNAL | Nome de apresentação do registro. | Não aceita NULL. |
| description | text | sim | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| source | "SpedRuleSource" | não | 'CONFIGURABLE'::"SpedRuleSource" | — | INTERNAL | Origem dos dados, da configuração ou do disparo; valores pertencem ao domínio da tabela. | Não aceita NULL. |
| kind | "SpedRuleKind" | não | — | — | INTERNAL | Categoria do mecanismo ou regra SPED. | Não aceita NULL. |
| severity | "SpedRuleSeverity" | não | 'ERROR'::"SpedRuleSeverity" | — | INTERNAL | Severidade atribuída às ocorrências da regra. | Não aceita NULL. |
| active | boolean | não | false | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| executionOrder | integer | não | 0 | — | INTERNAL | Prioridade relativa de execução da regra. | Não aceita NULL. |
| createdByUserId | integer | sim | — | — | INTERNAL | Usuário que criou a configuração, versão ou artefato. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| operationalMode | "SpedRuleOperationalMode" | não | 'SHADOW'::"SpedRuleOperationalMode" | — | INTERNAL | Modo operacional configurado para execução da regra. | Não aceita NULL. |
| groupId | integer | sim | — | — | INTERNAL | Grupo de parâmetros ou de análise ao qual pertence o registro; consulte a relação física. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| deletedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da exclusão lógica; ausente enquanto o registro não foi excluído. | A ação indicada por este campo ainda não ocorreu ou não foi registrada. |

### Chaves, restrições e índices de SpedRule

- **SpedRule_active_executionOrder_idx**: `CREATE INDEX "SpedRule_active_executionOrder_idx" ON public."SpedRule" USING btree (active, "executionOrder")`
- **SpedRule_analysisTypeId_fkey**: `FOREIGN KEY ("analysisTypeId") REFERENCES "AnalysisType"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **SpedRule_analysisTypeId_key**: `CREATE UNIQUE INDEX "SpedRule_analysisTypeId_key" ON public."SpedRule" USING btree ("analysisTypeId")`
- **SpedRule_code_key**: `CREATE UNIQUE INDEX "SpedRule_code_key" ON public."SpedRule" USING btree (code)`
- **SpedRule_createdByUserId_fkey**: `FOREIGN KEY ("createdByUserId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **SpedRule_currentVersionId_fkey**: `FOREIGN KEY ("currentVersionId") REFERENCES "SpedRuleVersion"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **SpedRule_currentVersionId_key**: `CREATE UNIQUE INDEX "SpedRule_currentVersionId_key" ON public."SpedRule" USING btree ("currentVersionId")`
- **SpedRule_deletedAt_idx**: `CREATE INDEX "SpedRule_deletedAt_idx" ON public."SpedRule" USING btree ("deletedAt")`
- **SpedRule_groupId_fkey**: `FOREIGN KEY ("groupId") REFERENCES "SpedAnalysisGroup"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **SpedRule_groupId_idx**: `CREATE INDEX "SpedRule_groupId_idx" ON public."SpedRule" USING btree ("groupId")`
- **SpedRule_operationalMode_executionOrder_idx**: `CREATE INDEX "SpedRule_operationalMode_executionOrder_idx" ON public."SpedRule" USING btree ("operationalMode", "executionOrder")`
- **SpedRule_pkey**: `CREATE UNIQUE INDEX "SpedRule_pkey" ON public."SpedRule" USING btree (id)`
- **SpedRule_pkey**: `PRIMARY KEY (id)`
- **SpedRule_source_kind_idx**: `CREATE INDEX "SpedRule_source_kind_idx" ON public."SpedRule" USING btree (source, kind)`

## public.SpedRuleAuditLog

Trilha de ações sobre regras e versões, com estados anterior/posterior e justificativa.

Responsável: **API de Análise e SPED** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/analysis.json).

Mantido pela importação de arquivos, motor de análises e versionamento de regras. Preservar versões e auditoria; arquivos seguem armazenamento central.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | bigint | não | nextval('"SpedRuleAuditLog_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| ruleId | integer | não | — | — | INTERNAL | Identidade estável da regra SPED. | Não aceita NULL. |
| ruleVersionId | integer | sim | — | — | INTERNAL | Versão exata da regra SPED usada na ação ou execução. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| action | "SpedRuleAuditAction" | não | — | — | INTERNAL | Ação auditada sobre a regra ou grupo. | Não aceita NULL. |
| before | jsonb | sim | — | — | INTERNAL | Fotografia estruturada anterior/posterior à ação auditada; revisar conteúdo antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| after | jsonb | sim | — | — | INTERNAL | Fotografia estruturada anterior/posterior à ação auditada; revisar conteúdo antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| reason | text | sim | — | — | INTERNAL | Motivo da ação, execução ou disparo no contexto da tabela. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| userId | integer | sim | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |

### Chaves, restrições e índices de SpedRuleAuditLog

- **SpedRuleAuditLog_pkey**: `CREATE UNIQUE INDEX "SpedRuleAuditLog_pkey" ON public."SpedRuleAuditLog" USING btree (id)`
- **SpedRuleAuditLog_pkey**: `PRIMARY KEY (id)`
- **SpedRuleAuditLog_ruleId_createdAt_idx**: `CREATE INDEX "SpedRuleAuditLog_ruleId_createdAt_idx" ON public."SpedRuleAuditLog" USING btree ("ruleId", "createdAt")`
- **SpedRuleAuditLog_ruleId_fkey**: `FOREIGN KEY ("ruleId") REFERENCES "SpedRule"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **SpedRuleAuditLog_ruleVersionId_fkey**: `FOREIGN KEY ("ruleVersionId") REFERENCES "SpedRuleVersion"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **SpedRuleAuditLog_ruleVersionId_idx**: `CREATE INDEX "SpedRuleAuditLog_ruleVersionId_idx" ON public."SpedRuleAuditLog" USING btree ("ruleVersionId")`
- **SpedRuleAuditLog_userId_createdAt_idx**: `CREATE INDEX "SpedRuleAuditLog_userId_createdAt_idx" ON public."SpedRuleAuditLog" USING btree ("userId", "createdAt")`
- **SpedRuleAuditLog_userId_fkey**: `FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`

## public.SpedRuleException

Exceção condicional de uma versão de regra, com precedência e validade opcional.

Responsável: **API de Análise e SPED** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/analysis.json).

Mantido pela importação de arquivos, motor de análises e versionamento de regras. Preservar versões e auditoria; arquivos seguem armazenamento central.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"SpedRuleException_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| ruleVersionId | integer | não | — | — | INTERNAL | Versão exata da regra SPED usada na ação ou execução. | Não aceita NULL. |
| name | text | não | — | — | INTERNAL | Nome de apresentação do registro. | Não aceita NULL. |
| description | text | sim | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| condition | jsonb | não | — | — | INTERNAL | Condição declarativa que ativa a exceção da regra. | Não aceita NULL. |
| active | boolean | não | true | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| order | integer | não | 0 | — | INTERNAL | Ordem de apresentação ou processamento dentro do agrupamento pai. | Não aceita NULL. |
| validFrom | timestamp(3) without time zone | sim | — | — | INTERNAL | Início/fim da vigência da exceção; ausência deixa o respectivo limite em aberto. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| validUntil | timestamp(3) without time zone | sim | — | — | INTERNAL | Início/fim da vigência da exceção; ausência deixa o respectivo limite em aberto. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de SpedRuleException

- **SpedRuleException_pkey**: `CREATE UNIQUE INDEX "SpedRuleException_pkey" ON public."SpedRuleException" USING btree (id)`
- **SpedRuleException_pkey**: `PRIMARY KEY (id)`
- **SpedRuleException_ruleVersionId_active_order_idx**: `CREATE INDEX "SpedRuleException_ruleVersionId_active_order_idx" ON public."SpedRuleException" USING btree ("ruleVersionId", active, "order")`
- **SpedRuleException_ruleVersionId_fkey**: `FOREIGN KEY ("ruleVersionId") REFERENCES "SpedRuleVersion"(id) ON UPDATE CASCADE ON DELETE CASCADE`

## public.SpedRuleExecution

Execução de uma versão de regra sobre análise/arquivo, resumo, amostra de ocorrências e duração.

Responsável: **API de Análise e SPED** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/analysis.json).

Mantido pela importação de arquivos, motor de análises e versionamento de regras. Preservar versões e auditoria; arquivos seguem armazenamento central.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | bigint | não | nextval('"SpedRuleExecution_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| ruleId | integer | não | — | — | INTERNAL | Identidade estável da regra SPED. | Não aceita NULL. |
| ruleVersionId | integer | sim | — | — | INTERNAL | Versão exata da regra SPED usada na ação ou execução. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| arquivoAnaliseId | integer | não | — | — | INTERNAL | Arquivo importado que originou a análise, execução ou teste. | Não aceita NULL. |
| analysisResultId | bigint | sim | — | — | INTERNAL | Resultado de análise sobre o qual a regra foi executada. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| status | "SpedRuleExecutionStatus" | não | — | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| issueCount | integer | sim | — | — | INTERNAL | Quantidade de ocorrências produzidas pela regra. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| durationMs | integer | sim | — | — | INTERNAL | Duração do processamento em milissegundos. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| errorMessage | text | sim | — | — | INTERNAL | Mensagem diagnóstica da falha; pode conter contexto operacional e requer revisão antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| startedAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de início do processamento. | Não aceita NULL. |
| finishedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante de término do processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| mode | "SpedRuleExecutionMode" | não | 'SHADOW'::"SpedRuleExecutionMode" | — | INTERNAL | Modo de autenticação ou execução usado no contexto da tabela. | Não aceita NULL. |
| summary | jsonb | sim | — | — | INTERNAL | Resumo estruturado do processamento, contagens e conclusões do domínio. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| sampleIssues | jsonb | sim | — | — | INTERNAL | Amostra limitada das ocorrências da execução; não representa necessariamente a lista integral. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |

### Chaves, restrições e índices de SpedRuleExecution

- **SpedRuleExecution_analysisResultId_fkey**: `FOREIGN KEY ("analysisResultId") REFERENCES "AnalysisResult"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **SpedRuleExecution_analysisResultId_key**: `CREATE UNIQUE INDEX "SpedRuleExecution_analysisResultId_key" ON public."SpedRuleExecution" USING btree ("analysisResultId")`
- **SpedRuleExecution_arquivoAnaliseId_fkey**: `FOREIGN KEY ("arquivoAnaliseId") REFERENCES "ArquivoAnalise"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **SpedRuleExecution_arquivoAnaliseId_mode_status_idx**: `CREATE INDEX "SpedRuleExecution_arquivoAnaliseId_mode_status_idx" ON public."SpedRuleExecution" USING btree ("arquivoAnaliseId", mode, status)`
- **SpedRuleExecution_arquivoAnaliseId_status_idx**: `CREATE INDEX "SpedRuleExecution_arquivoAnaliseId_status_idx" ON public."SpedRuleExecution" USING btree ("arquivoAnaliseId", status)`
- **SpedRuleExecution_pkey**: `CREATE UNIQUE INDEX "SpedRuleExecution_pkey" ON public."SpedRuleExecution" USING btree (id)`
- **SpedRuleExecution_pkey**: `PRIMARY KEY (id)`
- **SpedRuleExecution_ruleId_fkey**: `FOREIGN KEY ("ruleId") REFERENCES "SpedRule"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **SpedRuleExecution_ruleId_startedAt_idx**: `CREATE INDEX "SpedRuleExecution_ruleId_startedAt_idx" ON public."SpedRuleExecution" USING btree ("ruleId", "startedAt")`
- **SpedRuleExecution_ruleVersionId_fkey**: `FOREIGN KEY ("ruleVersionId") REFERENCES "SpedRuleVersion"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **SpedRuleExecution_ruleVersionId_idx**: `CREATE INDEX "SpedRuleExecution_ruleVersionId_idx" ON public."SpedRuleExecution" USING btree ("ruleVersionId")`

## public.SpedRuleTestRun

Teste de uma versão de regra sobre arquivo, incluindo ocorrências e responsável.

Responsável: **API de Análise e SPED** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/analysis.json).

Mantido pela importação de arquivos, motor de análises e versionamento de regras. Preservar versões e auditoria; arquivos seguem armazenamento central.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | bigint | não | nextval('"SpedRuleTestRun_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| ruleVersionId | integer | não | — | — | INTERNAL | Versão exata da regra SPED usada na ação ou execução. | Não aceita NULL. |
| arquivoAnaliseId | integer | não | — | — | INTERNAL | Arquivo importado que originou a análise, execução ou teste. | Não aceita NULL. |
| status | "SpedRuleExecutionStatus" | não | — | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| summary | jsonb | sim | — | — | INTERNAL | Resumo estruturado do processamento, contagens e conclusões do domínio. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| issues | jsonb | sim | — | — | INTERNAL | Ocorrências retornadas pelo teste da regra SPED. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| durationMs | integer | sim | — | — | INTERNAL | Duração do processamento em milissegundos. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| errorMessage | text | sim | — | — | INTERNAL | Mensagem diagnóstica da falha; pode conter contexto operacional e requer revisão antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| createdByUserId | integer | sim | — | — | INTERNAL | Usuário que criou a configuração, versão ou artefato. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| startedAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de início do processamento. | Não aceita NULL. |
| finishedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante de término do processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |

### Chaves, restrições e índices de SpedRuleTestRun

- **SpedRuleTestRun_arquivoAnaliseId_fkey**: `FOREIGN KEY ("arquivoAnaliseId") REFERENCES "ArquivoAnalise"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **SpedRuleTestRun_arquivoAnaliseId_status_idx**: `CREATE INDEX "SpedRuleTestRun_arquivoAnaliseId_status_idx" ON public."SpedRuleTestRun" USING btree ("arquivoAnaliseId", status)`
- **SpedRuleTestRun_createdByUserId_fkey**: `FOREIGN KEY ("createdByUserId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **SpedRuleTestRun_createdByUserId_startedAt_idx**: `CREATE INDEX "SpedRuleTestRun_createdByUserId_startedAt_idx" ON public."SpedRuleTestRun" USING btree ("createdByUserId", "startedAt")`
- **SpedRuleTestRun_pkey**: `CREATE UNIQUE INDEX "SpedRuleTestRun_pkey" ON public."SpedRuleTestRun" USING btree (id)`
- **SpedRuleTestRun_pkey**: `PRIMARY KEY (id)`
- **SpedRuleTestRun_ruleVersionId_fkey**: `FOREIGN KEY ("ruleVersionId") REFERENCES "SpedRuleVersion"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **SpedRuleTestRun_ruleVersionId_startedAt_idx**: `CREATE INDEX "SpedRuleTestRun_ruleVersionId_startedAt_idx" ON public."SpedRuleTestRun" USING btree ("ruleVersionId", "startedAt")`

## public.SpedRuleVersion

Versão da definição de regra e da saída, com checksum, publicação e responsáveis.

Responsável: **API de Análise e SPED** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/analysis.json).

Mantido pela importação de arquivos, motor de análises e versionamento de regras. Preservar versões e auditoria; arquivos seguem armazenamento central.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"SpedRuleVersion_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| ruleId | integer | não | — | — | INTERNAL | Identidade estável da regra SPED. | Não aceita NULL. |
| version | integer | não | — | — | INTERNAL | Número da versão funcional do recurso. | Não aceita NULL. |
| status | "SpedRuleVersionStatus" | não | 'DRAFT'::"SpedRuleVersionStatus" | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| definition | jsonb | não | — | — | INTERNAL | Definição declarativa das condições e ações da regra SPED. | Não aceita NULL. |
| resultDefinition | jsonb | não | — | — | INTERNAL | Contrato declarativo dos campos e apresentação da saída da regra. | Não aceita NULL. |
| checksum | text | não | — | — | INTERNAL | Resumo criptográfico usado para detectar alteração de conteúdo. | Não aceita NULL. |
| createdByUserId | integer | sim | — | — | INTERNAL | Usuário que criou a configuração, versão ou artefato. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| approvedByUserId | integer | sim | — | — | INTERNAL | Usuário responsável pela aprovação da versão. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| publishedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante de publicação do recurso ou artefato. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |

### Chaves, restrições e índices de SpedRuleVersion

- **SpedRuleVersion_approvedByUserId_fkey**: `FOREIGN KEY ("approvedByUserId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **SpedRuleVersion_createdByUserId_fkey**: `FOREIGN KEY ("createdByUserId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **SpedRuleVersion_pkey**: `CREATE UNIQUE INDEX "SpedRuleVersion_pkey" ON public."SpedRuleVersion" USING btree (id)`
- **SpedRuleVersion_pkey**: `PRIMARY KEY (id)`
- **SpedRuleVersion_ruleId_checksum_key**: `CREATE UNIQUE INDEX "SpedRuleVersion_ruleId_checksum_key" ON public."SpedRuleVersion" USING btree ("ruleId", checksum)`
- **SpedRuleVersion_ruleId_fkey**: `FOREIGN KEY ("ruleId") REFERENCES "SpedRule"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **SpedRuleVersion_ruleId_version_key**: `CREATE UNIQUE INDEX "SpedRuleVersion_ruleId_version_key" ON public."SpedRuleVersion" USING btree ("ruleId", version)`
- **SpedRuleVersion_status_publishedAt_idx**: `CREATE INDEX "SpedRuleVersion_status_publishedAt_idx" ON public."SpedRuleVersion" USING btree (status, "publishedAt")`

## public.StatusAnalise

Estados de processamento disponíveis para arquivos de análise.

Responsável: **API de Análise e SPED** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/analysis.json).

Mantido pela importação de arquivos, motor de análises e versionamento de regras. Preservar versões e auditoria; arquivos seguem armazenamento central.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"StatusAnalise_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| descricao | text | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |

### Chaves, restrições e índices de StatusAnalise

- **StatusAnalise_pkey**: `CREATE UNIQUE INDEX "StatusAnalise_pkey" ON public."StatusAnalise" USING btree (id)`
- **StatusAnalise_pkey**: `PRIMARY KEY (id)`
