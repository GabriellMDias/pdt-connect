# Banco: finance

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [public.CostCenter](#publiccostcenter)
- [public.CostCenterApportionmentPreviewItem](#publiccostcenterapportionmentpreviewitem)
- [public.CostCenterApportionmentPreviewRun](#publiccostcenterapportionmentpreviewrun)
- [public.CostCenterType](#publiccostcentertype)
- [public.CostCenterTypeItem](#publiccostcentertypeitem)
- [public.DailyResultLineConfig](#publicdailyresultlineconfig)
- [public.Department](#publicdepartment)
- [public.Expense](#publicexpense)
- [public.ExpenseApportionment](#publicexpenseapportionment)
- [public.ExpenseType](#publicexpensetype)
- [public.MonthlyResult](#publicmonthlyresult)
- [public.MonthlyResultConsolidation](#publicmonthlyresultconsolidation)
- [public.MonthlyResultManualEditLog](#publicmonthlyresultmanualeditlog)
- [public.PendingCostCenterTypeNotification](#publicpendingcostcentertypenotification)
- [public.PreExpense](#publicpreexpense)
- [public.PreExpenseApportionment](#publicpreexpenseapportionment)
- [public.Store](#publicstore)

## public.CostCenter

Centros de custo usados nos resultados e rateios.

Responsável: **API de Financeiro e Resultado** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

Mantido pelos serviços de apuração, lançamentos e configuração financeira. Consolidação e estorno seguem os fluxos do domínio; não excluir dados para refazer resultados sem revisão.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| description | text | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| activeStatus | boolean | sim | false | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |

### Chaves, restrições e índices de CostCenter

- **CostCenter_pkey**: `CREATE UNIQUE INDEX "CostCenter_pkey" ON public."CostCenter" USING btree (id)`
- **CostCenter_pkey**: `PRIMARY KEY (id)`

## public.CostCenterApportionmentPreviewItem

Diagnóstico por documento da prévia de rateio, incluindo tipo efetivo, avisos e detalhes da decisão.

Responsável: **API de Financeiro e Resultado** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

Mantido pelos serviços de apuração, lançamentos e configuração financeira. Consolidação e estorno seguem os fluxos do domínio; não excluir dados para refazer resultados sem revisão.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"CostCenterApportionmentPreviewItem_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| previewRunId | integer | não | — | — | INTERNAL | Execução da prévia de rateio à qual pertence o diagnóstico. | Não aceita NULL. |
| noteExpenseId | integer | sim | — | — | INTERNAL | Identificador da nota de despesa na origem. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| storeId | integer | sim | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| supplierId | integer | sim | — | — | INTERNAL | Código do fornecedor na origem ERP. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| supplierName | text | sim | — | — | INTERNAL | Nome do fornecedor observado no documento. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| entryDate | timestamp(3) without time zone | sim | — | — | INTERNAL | Data de entrada do documento na origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| competence | text | não | — | — | INTERNAL | Competência atribuída ao documento para rateio. | Não aceita NULL. |
| status | text | não | — | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| effectiveCostCenterTypeVrId | integer | sim | — | — | INTERNAL | Tipo de rateio VRMaster efetivamente escolhido para o documento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| effectiveCostCenterTypeId | integer | sim | — | — | INTERNAL | Tipo de rateio PDT efetivamente escolhido para o documento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| warnings | jsonb | sim | — | — | INTERNAL | Avisos de validação e conciliação produzidos na prévia. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| details | jsonb | não | — | — | INTERNAL | Detalhes estruturados do evento ou diagnóstico; revisar conteúdo antes de compartilhar. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| documentSource | text | não | 'NOTA_DESPESA'::text | — | INTERNAL | Discriminador da origem do documento analisado. | Não aceita NULL. |
| noteEntryId | integer | sim | — | — | INTERNAL | Identificador da nota de entrada na origem. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| entryTypeId | integer | sim | — | — | INTERNAL | Tipo de entrada do documento na origem ERP. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| otherExpenseId | integer | sim | — | — | INTERNAL | Identificador da despesa avulsa na origem. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |

### Chaves, restrições e índices de CostCenterApportionmentPreviewItem

- **CostCenterApportionmentPreviewItem_documentSource_idx**: `CREATE INDEX "CostCenterApportionmentPreviewItem_documentSource_idx" ON public."CostCenterApportionmentPreviewItem" USING btree ("documentSource")`
- **CostCenterApportionmentPreviewItem_entryTypeId_idx**: `CREATE INDEX "CostCenterApportionmentPreviewItem_entryTypeId_idx" ON public."CostCenterApportionmentPreviewItem" USING btree ("entryTypeId")`
- **CostCenterApportionmentPreviewItem_noteEntryId_idx**: `CREATE INDEX "CostCenterApportionmentPreviewItem_noteEntryId_idx" ON public."CostCenterApportionmentPreviewItem" USING btree ("noteEntryId")`
- **CostCenterApportionmentPreviewItem_noteExpenseId_idx**: `CREATE INDEX "CostCenterApportionmentPreviewItem_noteExpenseId_idx" ON public."CostCenterApportionmentPreviewItem" USING btree ("noteExpenseId")`
- **CostCenterApportionmentPreviewItem_otherExpenseId_idx**: `CREATE INDEX "CostCenterApportionmentPreviewItem_otherExpenseId_idx" ON public."CostCenterApportionmentPreviewItem" USING btree ("otherExpenseId")`
- **CostCenterApportionmentPreviewItem_pkey**: `CREATE UNIQUE INDEX "CostCenterApportionmentPreviewItem_pkey" ON public."CostCenterApportionmentPreviewItem" USING btree (id)`
- **CostCenterApportionmentPreviewItem_pkey**: `PRIMARY KEY (id)`
- **CostCenterApportionmentPreviewItem_previewRunId_fkey**: `FOREIGN KEY ("previewRunId") REFERENCES "CostCenterApportionmentPreviewRun"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **CostCenterApportionmentPreviewItem_previewRunId_idx**: `CREATE INDEX "CostCenterApportionmentPreviewItem_previewRunId_idx" ON public."CostCenterApportionmentPreviewItem" USING btree ("previewRunId")`
- **CostCenterApportionmentPreviewItem_status_idx**: `CREATE INDEX "CostCenterApportionmentPreviewItem_status_idx" ON public."CostCenterApportionmentPreviewItem" USING btree (status)`

## public.CostCenterApportionmentPreviewRun

Execução diagnóstica da prévia de rateio de documentos, vinculável a uma ação agendada; não é o rateio definitivo.

Responsável: **API de Financeiro e Resultado** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

Mantido pelos serviços de apuração, lançamentos e configuração financeira. Consolidação e estorno seguem os fluxos do domínio; não excluir dados para refazer resultados sem revisão.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"CostCenterApportionmentPreviewRun_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| codeJobRunId | integer | sim | — | — | INTERNAL | Execução da ação de código que originou o processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| source | text | não | 'JOB'::text | — | INTERNAL | Origem dos dados, da configuração ou do disparo; valores pertencem ao domínio da tabela. | Não aceita NULL. |
| status | text | não | — | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| startedAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de início do processamento. | Não aceita NULL. |
| finishedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante de término do processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| durationMs | integer | sim | — | — | INTERNAL | Duração do processamento em milissegundos. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| summary | jsonb | sim | — | — | INTERNAL | Resumo estruturado do processamento, contagens e conclusões do domínio. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |

### Chaves, restrições e índices de CostCenterApportionmentPreviewRun

- **CostCenterApportionmentPreviewRun_codeJobRunId_idx**: `CREATE INDEX "CostCenterApportionmentPreviewRun_codeJobRunId_idx" ON public."CostCenterApportionmentPreviewRun" USING btree ("codeJobRunId")`
- **CostCenterApportionmentPreviewRun_createdAt_idx**: `CREATE INDEX "CostCenterApportionmentPreviewRun_createdAt_idx" ON public."CostCenterApportionmentPreviewRun" USING btree ("createdAt")`
- **CostCenterApportionmentPreviewRun_pkey**: `CREATE UNIQUE INDEX "CostCenterApportionmentPreviewRun_pkey" ON public."CostCenterApportionmentPreviewRun" USING btree (id)`
- **CostCenterApportionmentPreviewRun_pkey**: `PRIMARY KEY (id)`

## public.CostCenterType

Tipos de rateio e correspondência com centros de resultado dos ERPs; participação pode depender de loja e centro.

Responsável: **API de Financeiro e Resultado** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

Mantido pelos serviços de apuração, lançamentos e configuração financeira. Consolidação e estorno seguem os fluxos do domínio; não excluir dados para refazer resultados sem revisão.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"CostCenterType_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| description | text | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| activeStatus | boolean | sim | false | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| id_costcentertype_vr | integer | não | — | — | INTERNAL | Identificador do tipo de rateio correspondente no VRMaster. | Não aceita NULL. |
| codcencus_sankhya | integer | sim | — | — | INTERNAL | Código do centro de resultado correspondente no Sankhya. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| useParticipationStore | boolean | não | — | — | INTERNAL | Seleciona a apuração por participação no escopo indicado, em vez de percentual fixo. | Não aceita NULL. |
| useParticipationCostCenter | boolean | não | — | — | INTERNAL | Seleciona a apuração por participação no escopo indicado, em vez de percentual fixo. | Não aceita NULL. |
| verified | boolean | não | false | — | INTERNAL | Indica conferência da configuração de rateio. | Não aceita NULL. |

### Chaves, restrições e índices de CostCenterType

- **CostCenterType_codcencus_sankhya_key**: `CREATE UNIQUE INDEX "CostCenterType_codcencus_sankhya_key" ON public."CostCenterType" USING btree (codcencus_sankhya)`
- **CostCenterType_id_costcentertype_vr_key**: `CREATE UNIQUE INDEX "CostCenterType_id_costcentertype_vr_key" ON public."CostCenterType" USING btree (id_costcentertype_vr)`
- **CostCenterType_pkey**: `CREATE UNIQUE INDEX "CostCenterType_pkey" ON public."CostCenterType" USING btree (id)`
- **CostCenterType_pkey**: `PRIMARY KEY (id)`

## public.CostCenterTypeItem

Distribuição percentual ou por participação de um tipo de rateio por loja e centro de custo.

Responsável: **API de Financeiro e Resultado** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

Mantido pelos serviços de apuração, lançamentos e configuração financeira. Consolidação e estorno seguem os fluxos do domínio; não excluir dados para refazer resultados sem revisão.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"CostCenterTypeItem_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| costCenterTypeId | integer | não | — | — | INTERNAL | Tipo de rateio definido no PDT Connect. | Não aceita NULL. |
| costCenterId | integer | sim | — | — | INTERNAL | Centro de custo associado à apuração ou distribuição. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| storeId | integer | sim | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| percentage | double precision | sim | — | — | INTERNAL | Percentual configurado para distribuição; não confundir com participação calculada. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| participation | boolean | sim | — | — | INTERNAL | Participação utilizada no rateio por loja/centro de custo. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |

### Chaves, restrições e índices de CostCenterTypeItem

- **CostCenterTypeItem_costCenterId_fkey**: `FOREIGN KEY ("costCenterId") REFERENCES "CostCenter"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **CostCenterTypeItem_costCenterTypeId_fkey**: `FOREIGN KEY ("costCenterTypeId") REFERENCES "CostCenterType"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **CostCenterTypeItem_pkey**: `CREATE UNIQUE INDEX "CostCenterTypeItem_pkey" ON public."CostCenterTypeItem" USING btree (id)`
- **CostCenterTypeItem_pkey**: `PRIMARY KEY (id)`
- **CostCenterTypeItem_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE SET NULL`

## public.DailyResultLineConfig

Linhas configuráveis do Resultado Diário: origem, cálculo, estilo, detalhes e vínculo à DRE VRMaster.

Responsável: **API de Financeiro e Resultado** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

Mantido pelo cadastro do Resultado Diário. A desativação também oculta a linha. O seed de inicialização repõe chaves padrão ausentes e preserva as existentes. A restauração explícita reaplica os valores padrão em uma transação.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"DailyResultLineConfig_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| lineId | text | não | — | — | INTERNAL | Chave lógica única usada nas referências entre linhas e para identificar os padrões no seed. | Não aceita NULL. |
| label | text | não | — | — | INTERNAL | Rótulo amigável usado na interface. | Não aceita NULL. |
| order | integer | não | — | — | INTERNAL | Posição na listagem. A API ordena pelo ID da linha em caso de empate. | Não aceita NULL. |
| sourceType | "DailyResultLineSourceType" | não | — | — | INTERNAL | Tipo que determina como a linha obtém o valor, calcula um agregado ou atua como grupo. | Não aceita NULL. |
| format | "DailyResultLineFormat" | sim | — | — | INTERNAL | Formato monetário ou percentual das linhas de valor. | Grupo sem formato de linha de valor. |
| visible | boolean | não | true | — | INTERNAL | Habilita a apresentação do campo ou linha; não concede autorização de acesso. | Não aceita NULL. |
| bold | boolean | não | false | — | INTERNAL | Aplica destaque tipográfico à linha do Resultado Diário. | Não aceita NULL. |
| shade | boolean | não | false | — | INTERNAL | Aplica fundo de destaque à linha do Resultado Diário. | Não aceita NULL. |
| sourceConfig | jsonb | sim | — | — | INTERNAL | Configuração da fonte. Em Campo Direto, inclui a origem, os termos da DRE ou grupos de conciliação e as exceções de contas do VRMaster. | Fonte sem configuração própria no JSON. A API serializa tanto SQL NULL quanto JSON null como null. |
| calculationConfig | jsonb | sim | — | — | INTERNAL | Definição dos termos de soma ou das referências e totalização de participação. | Linha sem cálculo declarativo registrado. |
| styleConfig | jsonb | sim | — | — | INTERNAL | Configuração visual da linha do Resultado Diário. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| vrDreId | integer | sim | — | — | INTERNAL | Identificador da DRE no VRMaster. Também atende o vínculo legado da linha de Campo Direto. | Sem DRE nesse campo. Termos ou grupos ainda podem estar em sourceConfig. |
| vrDreItemId | integer | sim | — | — | INTERNAL | Identificador do item da DRE no VRMaster. | Sem item específico de DRE registrado. |
| vrDreType | text | sim | — | — | INTERNAL | Tipo e regra de totalização da linha de DRE na origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| vrDreTotalizationType | text | sim | — | — | INTERNAL | Tipo e regra de totalização da linha de DRE na origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| detailConfig | jsonb | sim | — | — | INTERNAL | Configuração da consulta ou navegação de detalhamento da linha. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| active | boolean | não | true | — | INTERNAL | Controla a inclusão na listagem padrão. A administração pode consultar linhas inativas explicitamente. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de DailyResultLineConfig

- **DailyResultLineConfig_active_visible_order_idx**: `CREATE INDEX "DailyResultLineConfig_active_visible_order_idx" ON public."DailyResultLineConfig" USING btree (active, visible, "order")`
- **DailyResultLineConfig_lineId_key**: `CREATE UNIQUE INDEX "DailyResultLineConfig_lineId_key" ON public."DailyResultLineConfig" USING btree ("lineId")`
- **DailyResultLineConfig_pkey**: `CREATE UNIQUE INDEX "DailyResultLineConfig_pkey" ON public."DailyResultLineConfig" USING btree (id)`
- **DailyResultLineConfig_pkey**: `PRIMARY KEY (id)`
- **DailyResultLineConfig_sourceType_idx**: `CREATE INDEX "DailyResultLineConfig_sourceType_idx" ON public."DailyResultLineConfig" USING btree ("sourceType")`

## public.Department

Departamentos associados a centro de custo e níveis/códigos do VRMaster.

Responsável: **API de Financeiro e Resultado** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

Mantido pelos serviços de apuração, lançamentos e configuração financeira. Consolidação e estorno seguem os fluxos do domínio; não excluir dados para refazer resultados sem revisão.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('department_id_seq'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| costCenterId | integer | não | — | — | INTERNAL | Centro de custo associado à apuração ou distribuição. | Não aceita NULL. |
| description | text | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| departmentVrId1 | integer | não | — | — | INTERNAL | Código de classificação departamental no nível correspondente do VRMaster. | Não aceita NULL. |
| departmentVrId2 | integer | não | — | — | INTERNAL | Código de classificação departamental no nível correspondente do VRMaster. | Não aceita NULL. |
| level | integer | não | — | — | INTERNAL | Nível do departamento na hierarquia de classificação. | Não aceita NULL. |

### Chaves, restrições e índices de Department

- **Department_costCenterId_fkey**: `FOREIGN KEY ("costCenterId") REFERENCES "CostCenter"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **Department_pkey**: `CREATE UNIQUE INDEX "Department_pkey" ON public."Department" USING btree (id)`
- **Department_pkey**: `PRIMARY KEY (id)`

## public.Expense

Despesa lançada por loja, data e tipo, antes de sua distribuição nos centros de custo.

Responsável: **API Administrativa / Financeiro** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

ExpensesService lê e edita os campos escalares. A consulta individual inclui a loja, sem rateios. A criação HTTP atual falha ao encaminhar apportionments do DTO diretamente ao Prisma. Rateios persistidos impedem excluir a despesa por FK; o cadastro não os remove em cascata.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"Expense_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| storeId | integer | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| date | timestamp(3) without time zone | não | — | — | INTERNAL | Instante de referência do lançamento, armazenado como timestamp sem fuso. O Prisma serializa em ISO UTC; a edição com data sem horário passa no DTO e falha na persistência. | Não aceita NULL. |
| description | text | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| value | double precision | não | — | — | INTERNAL | Valor monetário antes do rateio, em double precision sem escala decimal fixa. O DTO exige valor positivo; o banco permite valores históricos não positivos. | Não aceita NULL. |
| expenseTypeId | integer | não | 0 | — | INTERNAL | Classificação da despesa ou do modelo de despesa. | Não aceita NULL. |

### Chaves, restrições e índices de Expense

- **Expense_expenseTypeId_fkey**: `FOREIGN KEY ("expenseTypeId") REFERENCES "ExpenseType"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **Expense_pkey**: `CREATE UNIQUE INDEX "Expense_pkey" ON public."Expense" USING btree (id)`
- **Expense_pkey**: `PRIMARY KEY (id)`
- **Expense_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE RESTRICT`

## public.ExpenseApportionment

Distribuição de uma despesa entre lojas e centros de custo, por percentual ou participação.

Responsável: **API Administrativa / Financeiro** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

Cada linha exige despesa, centro e loja existentes. A FK restringe a exclusão do pai. O controller de despesas não expõe os métodos de rateio do serviço nem coordena a criação/edição desses filhos; apportionments do DTO não é o nome da relação Prisma.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"ExpenseApportionment_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| expenseId | integer | não | — | — | INTERNAL | Despesa cuja distribuição está sendo configurada. | Não aceita NULL. |
| storeId | integer | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| percentage | double precision | sim | — | — | INTERNAL | Percentual configurado para distribuição; não confundir com participação calculada. | Percentual não configurado. ExpensesService não calcula valor substituto nem interpreta NULL como zero. |
| useParticipation | boolean | sim | — | — | INTERNAL | Seleciona a apuração por participação no escopo indicado, em vez de percentual fixo. | Modo de distribuição não informado. ExpensesService não define fallback para NULL nem o converte em false. |
| costCenterId | integer | não | — | — | INTERNAL | Centro de custo associado à apuração ou distribuição. | Não aceita NULL. |

### Chaves, restrições e índices de ExpenseApportionment

- **ExpenseApportionment_costCenterId_fkey**: `FOREIGN KEY ("costCenterId") REFERENCES "CostCenter"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **ExpenseApportionment_expenseId_fkey**: `FOREIGN KEY ("expenseId") REFERENCES "Expense"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **ExpenseApportionment_pkey**: `CREATE UNIQUE INDEX "ExpenseApportionment_pkey" ON public."ExpenseApportionment" USING btree (id)`
- **ExpenseApportionment_pkey**: `PRIMARY KEY (id)`
- **ExpenseApportionment_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE RESTRICT`

## public.ExpenseType

Classificação de despesas; a desativação mantém lançamentos históricos.

Responsável: **API de Financeiro e Resultado** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

Mantido pelos serviços de apuração, lançamentos e configuração financeira. Consolidação e estorno seguem os fluxos do domínio; não excluir dados para refazer resultados sem revisão.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"ExpenseType_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| description | text | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| isActived | boolean | não | — | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |

### Chaves, restrições e índices de ExpenseType

- **ExpenseType_pkey**: `CREATE UNIQUE INDEX "ExpenseType_pkey" ON public."ExpenseType" USING btree (id)`
- **ExpenseType_pkey**: `PRIMARY KEY (id)`

## public.MonthlyResult

Valores mensais por loja e centro de custo, usados na apuração do resultado.

Responsável: **API de Financeiro e Resultado** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

A confirmação grava os valores junto à situação da competência. A edição manual grava mudanças diretas junto à sua auditoria. O estorno mantém as linhas mensais, e a nova confirmação atualiza os centros recalculados.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"MonthlyResult_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| storeId | integer | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| costCenterId | integer | não | — | — | INTERNAL | Centro de custo associado à apuração ou distribuição. | Não aceita NULL. |
| date | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Data de referência do resultado. A confirmação padroniza para o primeiro dia do mês. Registros legados podem usar outro dia da competência. | Não aceita NULL. |
| recBruta | double precision | não | — | — | INTERNAL | Receita bruta apurada para a loja/centro de custo no mês. | Não aceita NULL. |
| devolucao | double precision | não | — | — | INTERNAL | Valor de devoluções usado no resultado mensal. | Não aceita NULL. |
| imposto | double precision | não | — | — | INTERNAL | Valor de impostos usado no resultado mensal. | Não aceita NULL. |
| custo | double precision | não | — | — | INTERNAL | Custo das mercadorias na apuração mensal. | Não aceita NULL. |
| embalagem | double precision | não | — | — | INTERNAL | Custo de embalagens na apuração mensal. | Não aceita NULL. |
| quebra | double precision | não | — | — | INTERNAL | Valor das quebras na apuração mensal. | Não aceita NULL. |
| recCom | double precision | não | — | — | INTERNAL | Receitas comerciais da apuração mensal. | Não aceita NULL. |
| despesaPessoal | double precision | não | — | — | INTERNAL | Despesas de pessoal atribuídas ao centro de custo. | Não aceita NULL. |
| despesaOperacional | double precision | não | — | — | INTERNAL | Despesas operacionais atribuídas ao centro de custo. | Não aceita NULL. |
| despesaPessoalRat | double precision | não | 0 | — | INTERNAL | Despesas de pessoal distribuídas por rateio. | Não aceita NULL. |

### Chaves, restrições e índices de MonthlyResult

- **MonthlyResult_costCenterId_fkey**: `FOREIGN KEY ("costCenterId") REFERENCES "CostCenter"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **MonthlyResult_pkey**: `CREATE UNIQUE INDEX "MonthlyResult_pkey" ON public."MonthlyResult" USING btree (id)`
- **MonthlyResult_pkey**: `PRIMARY KEY (id)`
- **MonthlyResult_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE RESTRICT`

## public.MonthlyResultConsolidation

Situação operacional, datas e responsáveis da consolidação mensal por loja e competência.

Responsável: **API de Financeiro e Resultado** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

A confirmação atualiza a competência junto aos valores mensais. O estorno registra a mudança de situação e conserva os valores. Reconsolidar limpa os campos de estorno e atualiza a confirmação.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"MonthlyResultConsolidation_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| storeId | integer | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| month | timestamp(3) without time zone | não | — | — | INTERNAL | Competência normalizada para o primeiro dia do mês. Compõe a chave única com storeId. | Não aceita NULL. |
| status | "MonthlyResultConsolidationStatus" | não | 'NOT_CONSOLIDATED'::"MonthlyResultConsolidationStatus" | — | INTERNAL | Situação explícita da competência. Prevalece sobre a inferência pela existência de linhas em MonthlyResult. | Não aceita NULL. |
| consolidatedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da consolidação da competência. | Sem confirmação explícita registrada, como no estorno de uma competência inferida de valores legados. |
| consolidatedByUserId | integer | sim | — | — | INTERNAL | Usuário que confirmou a consolidação. | Confirmação sem operador gravado ou sem confirmação explícita. |
| reversedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante do estorno da consolidação. | Sem estorno registrado na situação atual. A confirmação posterior limpa este campo. |
| reversedByUserId | integer | sim | — | — | INTERNAL | Usuário que confirmou o estorno. | Sem operador de estorno registrado na situação atual. |
| notes | text | sim | — | — | INTERNAL | Mensagem de confirmação ou observação informada no estorno. | Situação sem observação registrada. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de MonthlyResultConsolidation

- **MonthlyResultConsolidation_consolidatedByUserId_fkey**: `FOREIGN KEY ("consolidatedByUserId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **MonthlyResultConsolidation_month_status_idx**: `CREATE INDEX "MonthlyResultConsolidation_month_status_idx" ON public."MonthlyResultConsolidation" USING btree (month, status)`
- **MonthlyResultConsolidation_pkey**: `CREATE UNIQUE INDEX "MonthlyResultConsolidation_pkey" ON public."MonthlyResultConsolidation" USING btree (id)`
- **MonthlyResultConsolidation_pkey**: `PRIMARY KEY (id)`
- **MonthlyResultConsolidation_reversedByUserId_fkey**: `FOREIGN KEY ("reversedByUserId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **MonthlyResultConsolidation_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **MonthlyResultConsolidation_storeId_month_key**: `CREATE UNIQUE INDEX "MonthlyResultConsolidation_storeId_month_key" ON public."MonthlyResultConsolidation" USING btree ("storeId", month)`
- **MonthlyResultConsolidation_storeId_status_idx**: `CREATE INDEX "MonthlyResultConsolidation_storeId_status_idx" ON public."MonthlyResultConsolidation" USING btree ("storeId", status)`

## public.MonthlyResultManualEditLog

Trilha de alterações manuais de um campo do resultado mensal, com valor anterior, novo valor e autor.

Responsável: **API de Financeiro e Resultado** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

O PUT de ajustes registra uma linha de auditoria por campo alterado na mesma transação do resultado. Repetir os mesmos valores não gera novos registros. A auditoria conserva os identificadores do momento da edição por referências lógicas.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"MonthlyResultManualEditLog_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| monthlyResultId | integer | sim | — | — | INTERNAL | Identificador lógico da linha mensal criada ou atualizada pela edição. | Resultado afetado sem identificador na trilha. O PUT atual preenche o campo. |
| storeId | integer | não | — | — | INTERNAL | Loja do valor mensal alterado. | Não aceita NULL. |
| costCenterId | integer | não | — | — | INTERNAL | Centro de custo associado à apuração ou distribuição. | Não aceita NULL. |
| month | timestamp(3) without time zone | não | — | — | INTERNAL | Competência da edição, no primeiro dia do mês. | Não aceita NULL. |
| field | text | não | — | — | INTERNAL | Nome do campo direto de MonthlyResult que foi gravado. | Não aceita NULL. |
| previousValue | double precision | sim | — | — | INTERNAL | Valor anterior à edição registrada. | A edição criou a linha mensal. Uma linha já existente pode ter valor anterior zero. |
| newValue | double precision | não | — | — | INTERNAL | Valor gravado pela edição registrada. | Não aceita NULL. |
| userId | integer | sim | — | — | INTERNAL | Identificador lógico do usuário autenticado que aplicou o ajuste. | Trilha registrada sem autor identificado. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |

### Chaves, restrições e índices de MonthlyResultManualEditLog

- **MonthlyResultManualEditLog_costCenterId_month_idx**: `CREATE INDEX "MonthlyResultManualEditLog_costCenterId_month_idx" ON public."MonthlyResultManualEditLog" USING btree ("costCenterId", month)`
- **MonthlyResultManualEditLog_field_idx**: `CREATE INDEX "MonthlyResultManualEditLog_field_idx" ON public."MonthlyResultManualEditLog" USING btree (field)`
- **MonthlyResultManualEditLog_monthlyResultId_idx**: `CREATE INDEX "MonthlyResultManualEditLog_monthlyResultId_idx" ON public."MonthlyResultManualEditLog" USING btree ("monthlyResultId")`
- **MonthlyResultManualEditLog_pkey**: `CREATE UNIQUE INDEX "MonthlyResultManualEditLog_pkey" ON public."MonthlyResultManualEditLog" USING btree (id)`
- **MonthlyResultManualEditLog_pkey**: `PRIMARY KEY (id)`
- **MonthlyResultManualEditLog_storeId_month_idx**: `CREATE INDEX "MonthlyResultManualEditLog_storeId_month_idx" ON public."MonthlyResultManualEditLog" USING btree ("storeId", month)`

## public.PendingCostCenterTypeNotification

Pendência de aviso para um tipo de rateio criado manualmente com chave. A presença da linha não comprova a confirmação dos itens no VRMaster.

Responsável: **API de Centros de Custo** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

Criada com o tipo e os itens no PDT. Após confirmação do ERP, a API remove a linha na transação que grava o aviso e os destinatários, inclusive na retomada. Sem destinatários, encerra a pendência sem aviso. Falhas preservam a linha para reenvio ou conciliação. A exclusão do tipo remove a pendência.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| costCenterTypeId | integer | não | — | sim | INTERNAL | ID local do tipo de rateio. Cada tipo pode ter no máximo uma pendência de criação. | Não aceita NULL. |
| requestId | uuid | não | — | — | INTERNAL | UUID da tentativa de criação. Corresponde ao request_id do recibo manual no banco da integração. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Início da transação local que gravou o tipo e a pendência. Permite identificar a antiguidade de avisos pendentes de conciliação. | Não aceita NULL. |

### Chaves, restrições e índices de PendingCostCenterTypeNotification

- **PendingCostCenterTypeNotification_costCenterTypeId_fkey**: `FOREIGN KEY ("costCenterTypeId") REFERENCES "CostCenterType"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **PendingCostCenterTypeNotification_pkey**: `CREATE UNIQUE INDEX "PendingCostCenterTypeNotification_pkey" ON public."PendingCostCenterTypeNotification" USING btree ("costCenterTypeId")`
- **PendingCostCenterTypeNotification_pkey**: `PRIMARY KEY ("costCenterTypeId")`
- **PendingCostCenterTypeNotification_requestId_key**: `CREATE UNIQUE INDEX "PendingCostCenterTypeNotification_requestId_key" ON public."PendingCostCenterTypeNotification" USING btree ("requestId")`

## public.PreExpense

Modelo de despesa por loja e tipo, com estado isActived; o cadastro não gera lançamentos automaticamente.

Responsável: **API Administrativa / Financeiro** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

O controller consulta modelos por ID e edita campos escalares. A listagem HTTP é interceptada pela rota de ID de despesa; a criação falha com apportionments do DTO. Rateios existentes restringem a exclusão. Nenhuma periodicidade ou retenção é definida neste cadastro.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"PreExpense_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| storeId | integer | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| description | text | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| expenseTypeId | integer | não | 0 | — | INTERNAL | Classificação da despesa ou do modelo de despesa. | Não aceita NULL. |
| isActived | boolean | não | — | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |

### Chaves, restrições e índices de PreExpense

- **PreExpense_expenseTypeId_fkey**: `FOREIGN KEY ("expenseTypeId") REFERENCES "ExpenseType"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **PreExpense_pkey**: `CREATE UNIQUE INDEX "PreExpense_pkey" ON public."PreExpense" USING btree (id)`
- **PreExpense_pkey**: `PRIMARY KEY (id)`
- **PreExpense_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE RESTRICT`

## public.PreExpenseApportionment

Configuração de distribuição dos modelos de despesa por loja e centro de custo.

Responsável: **API Administrativa / Financeiro** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

Cada linha exige modelo, centro e loja existentes e impede excluir o modelo por FK. O controller não expõe os métodos de rateio do serviço nem coordena a persistência desses filhos; a edição escalar do modelo mantém as linhas existentes.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"PreExpenseApportionment_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| preExpenseId | integer | não | — | — | INTERNAL | Modelo de despesa ao qual pertence a distribuição. | Não aceita NULL. |
| costCenterId | integer | não | — | — | INTERNAL | Centro de custo associado à apuração ou distribuição. | Não aceita NULL. |
| storeId | integer | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| percentage | double precision | sim | — | — | INTERNAL | Percentual configurado para distribuição; não confundir com participação calculada. | Percentual não configurado. ExpensesService não calcula valor substituto nem interpreta NULL como zero. |
| useParticipation | boolean | sim | — | — | INTERNAL | Seleciona a apuração por participação no escopo indicado, em vez de percentual fixo. | Modo de distribuição não informado. ExpensesService não define fallback para NULL nem o converte em false. |

### Chaves, restrições e índices de PreExpenseApportionment

- **PreExpenseApportionment_costCenterId_fkey**: `FOREIGN KEY ("costCenterId") REFERENCES "CostCenter"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **PreExpenseApportionment_pkey**: `CREATE UNIQUE INDEX "PreExpenseApportionment_pkey" ON public."PreExpenseApportionment" USING btree (id)`
- **PreExpenseApportionment_pkey**: `PRIMARY KEY (id)`
- **PreExpenseApportionment_preExpenseId_fkey**: `FOREIGN KEY ("preExpenseId") REFERENCES "PreExpense"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **PreExpenseApportionment_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE RESTRICT`

## public.Store

Lojas do PDT Connect utilizadas nos filtros e nas permissões de acesso.

Responsável: **API de Configuração / Web de Lojas** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/finance.json).

Cadastro compartilhado por filtros, permissões e domínios operacionais. A importação VRMaster atualiza somente a descrição dos IDs existentes. Novos registros recebem nome da origem e começam inativos. Linhas removidas da origem permanecem no PDT. Concessões em UserPermission, parâmetros em ParameterValue e outros vínculos restritivos impedem a exclusão. A troca de ID atualiza os vínculos e as chaves dos parâmetros da loja.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | — | sim | INTERNAL | Identificador da loja utilizado nas integrações e permissões. | Não aceita NULL. |
| description | text | sim | ''::text | — | INTERNAL | Descrição complementar da loja. | Descrição ausente no cadastro ou na origem VRMaster. A importação e o PATCH preservam NULL; texto vazio é um valor distinto. |
| storeName | text | sim | ''::text | — | INTERNAL | Nome apresentado nos filtros e seletores de lojas. | Nome de exibição ausente, inclusive em loja nova importada sem descrição. O PATCH aceita NULL; texto vazio é um valor distinto. |
| activeStatus | boolean | sim | false | — | INTERNAL | Indica se a loja está ativa no PDT Connect. | Estado não informado, distinto de false. As listagens da API incluem NULL; onlyActive nos seletores Web exige valor verdadeiro. |
| cnpj | text | não | — | — | INTERNAL | Cadastro Nacional da Pessoa Jurídica da loja. | Não aceita NULL. |

### Chaves, restrições e índices de Store

- **Store_cnpj_key**: `CREATE UNIQUE INDEX "Store_cnpj_key" ON public."Store" USING btree (cnpj)`
- **Store_pkey**: `CREATE UNIQUE INDEX "Store_pkey" ON public."Store" USING btree (id)`
- **Store_pkey**: `PRIMARY KEY (id)`
