# Banco: dictionary

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [public.DataDictionaryEntity](#publicdatadictionaryentity)
- [public.DataDictionaryField](#publicdatadictionaryfield)
- [public.DataDictionaryRelation](#publicdatadictionaryrelation)

## public.DataDictionaryEntity

Objeto importado ou gerenciado pelo Prisma no catálogo de dados, com fonte e presença física.

Responsável: **API e Web de Dados** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/dictionary.json).

Reconciliado por introspecção/Prisma e curadoria administrativa. Indisponibilidade física marca isPresent; não remove IDs usados em relatórios e dashboards.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"DataDictionaryEntity_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| source | "DataDictionarySource" | não | — | — | INTERNAL | Origem dos dados, da configuração ou do disparo; valores pertencem ao domínio da tabela. | Não aceita NULL. |
| schemaName | text | não | — | — | INTERNAL | Schema físico do objeto na fonte de dados. | Não aceita NULL. |
| objectName | text | não | — | — | INTERNAL | Nome físico da tabela ou view na fonte de dados. | Não aceita NULL. |
| objectType | "DataDictionaryObjectType" | não | — | — | INTERNAL | Tipo do objeto físico catalogado: tabela ou view. | Não aceita NULL. |
| label | text | não | — | — | INTERNAL | Rótulo amigável usado na interface. | Não aceita NULL. |
| description | text | sim | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| active | boolean | não | true | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| isPresent | boolean | não | true | — | INTERNAL | Indica presença na última reconciliação da estrutura; diferente da ativação administrativa. | Não aceita NULL. |
| prismaModel | text | sim | — | — | INTERNAL | Nome lógico do model Prisma usado para manter a identidade do objeto gerenciado. | Entidade não vinculada a um model gerenciado pelo manifesto Prisma. |
| schemaMetadata | jsonb | sim | — | — | INTERNAL | Metadados derivados das anotações Prisma; não sobrescrever diretamente pela interface. | Sem metadados derivados de anotações Prisma para esta entidade. |

### Chaves, restrições e índices de DataDictionaryEntity

- **DataDictionaryEntity_label_idx**: `CREATE INDEX "DataDictionaryEntity_label_idx" ON public."DataDictionaryEntity" USING btree (label)`
- **DataDictionaryEntity_pkey**: `CREATE UNIQUE INDEX "DataDictionaryEntity_pkey" ON public."DataDictionaryEntity" USING btree (id)`
- **DataDictionaryEntity_pkey**: `PRIMARY KEY (id)`
- **DataDictionaryEntity_source_active_idx**: `CREATE INDEX "DataDictionaryEntity_source_active_idx" ON public."DataDictionaryEntity" USING btree (source, active)`
- **DataDictionaryEntity_source_schemaName_objectName_key**: `CREATE UNIQUE INDEX "DataDictionaryEntity_source_schemaName_objectName_key" ON public."DataDictionaryEntity" USING btree (source, "schemaName", "objectName")`

## public.DataDictionaryField

Campo de uma entidade do catálogo, metadados curados, capacidades de uso e proteção de dados sensíveis.

Responsável: **API e Web de Dados** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/dictionary.json).

Reconciliado por introspecção/Prisma e curadoria administrativa. Indisponibilidade física marca isPresent; não remove IDs usados em relatórios e dashboards.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"DataDictionaryField_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| entityId | integer | não | — | — | INTERNAL | Entidade do dicionário à qual pertence o campo. | Não aceita NULL. |
| columnName | text | não | — | — | INTERNAL | Nome físico da coluna na fonte de dados. | Não aceita NULL. |
| label | text | não | — | — | INTERNAL | Rótulo amigável usado na interface. | Não aceita NULL. |
| description | text | sim | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| databaseType | text | não | — | — | INTERNAL | Tipo físico informado pelo catálogo da fonte. | Não aceita NULL. |
| logicalType | "DataDictionaryLogicalType" | não | — | — | INTERNAL | Tipo semântico usado nos filtros, formatos e consumidores do dicionário. | Não aceita NULL. |
| nullable | boolean | não | — | — | INTERNAL | Indica se o campo descrito aceita ausência de valor. | Não aceita NULL. |
| primaryKey | boolean | não | false | — | INTERNAL | Indica participação na chave primária do objeto descrito. | Não aceita NULL. |
| visible | boolean | não | true | — | INTERNAL | Habilita a apresentação do campo ou linha; não concede autorização de acesso. | Não aceita NULL. |
| searchable | boolean | não | false | — | INTERNAL | Habilita o uso do campo na capacidade indicada; não substitui autorização na API. | Não aceita NULL. |
| filterable | boolean | não | true | — | INTERNAL | Habilita o uso do campo na capacidade indicada; não substitui autorização na API. | Não aceita NULL. |
| sortable | boolean | não | true | — | INTERNAL | Habilita o uso do campo na capacidade indicada; não substitui autorização na API. | Não aceita NULL. |
| defaultFormat | text | sim | — | — | INTERNAL | Formato de apresentação sugerido para o campo. | Nenhum formato customizado sugerido; o consumidor usa o padrão do tipo. |
| displayOrder | integer | não | 0 | — | INTERNAL | Ordem de apresentação ou processamento dentro do agrupamento pai. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| isPresent | boolean | não | true | — | INTERNAL | Indica presença na última reconciliação da estrutura; diferente da ativação administrativa. | Não aceita NULL. |
| sensitive | boolean | não | false | — | INTERNAL | Protege o campo contra exposição e uso em lookups; a API também aplica regras conservadoras por nome/contexto. | Não aceita NULL. |
| prismaField | text | sim | — | — | INTERNAL | Nome lógico do campo Prisma, mantido independentemente do mapeamento físico. | Campo não vinculado a um campo lógico gerenciado pelo manifesto Prisma. |
| schemaMetadata | jsonb | sim | — | — | INTERNAL | Metadados derivados das anotações Prisma; não sobrescrever diretamente pela interface. | Sem metadados derivados de anotações Prisma para este campo. |

### Chaves, restrições e índices de DataDictionaryField

- **DataDictionaryField_entityId_columnName_key**: `CREATE UNIQUE INDEX "DataDictionaryField_entityId_columnName_key" ON public."DataDictionaryField" USING btree ("entityId", "columnName")`
- **DataDictionaryField_entityId_displayOrder_idx**: `CREATE INDEX "DataDictionaryField_entityId_displayOrder_idx" ON public."DataDictionaryField" USING btree ("entityId", "displayOrder")`
- **DataDictionaryField_entityId_fkey**: `FOREIGN KEY ("entityId") REFERENCES "DataDictionaryEntity"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **DataDictionaryField_pkey**: `CREATE UNIQUE INDEX "DataDictionaryField_pkey" ON public."DataDictionaryField" USING btree (id)`
- **DataDictionaryField_pkey**: `PRIMARY KEY (id)`

## public.DataDictionaryRelation

Relação manual, introspectada ou derivada do Prisma; inclui pares de campos para chaves compostas.

Responsável: **API e Web de Dados** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/dictionary.json).

Reconciliado por introspecção/Prisma e curadoria administrativa. Indisponibilidade física marca isPresent; não remove IDs usados em relatórios e dashboards.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"DataDictionaryRelation_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| name | text | não | — | — | INTERNAL | Nome de apresentação do registro. | Não aceita NULL. |
| sourceEntityId | integer | não | — | — | INTERNAL | Entidade de origem/destino da relação do dicionário. | Não aceita NULL. |
| sourceFieldId | integer | não | — | — | INTERNAL | Campo de origem/destino da relação; relações compostas usam também fieldPairs. | Não aceita NULL. |
| targetEntityId | integer | não | — | — | INTERNAL | Entidade de origem/destino da relação do dicionário. | Não aceita NULL. |
| targetFieldId | integer | não | — | — | INTERNAL | Campo de origem/destino da relação; relações compostas usam também fieldPairs. | Não aceita NULL. |
| relationType | "DataDictionaryRelationType" | não | — | — | INTERNAL | Cardinalidade lógica da relação descrita no dicionário. | Não aceita NULL. |
| active | boolean | não | true | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| isPresent | boolean | não | true | — | INTERNAL | Indica presença na última reconciliação da estrutura; diferente da ativação administrativa. | Não aceita NULL. |
| origin | text | não | 'MANUAL'::text | — | INTERNAL | Origem da relação: curadoria manual, introspecção PostgreSQL ou manifesto Prisma. | Não aceita NULL. |
| physicalKey | text | sim | — | — | INTERNAL | Identidade física usada para reconciliar a relação sem duplicar metadados. | Sem identidade física reconciliada, como em uma relação manual. |
| fieldPairs | jsonb | sim | — | — | INTERNAL | Pares ordenados de campos que compõem a relação, inclusive chaves compostas. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |

### Chaves, restrições e índices de DataDictionaryRelation

- **DataDictionaryRelation_pkey**: `CREATE UNIQUE INDEX "DataDictionaryRelation_pkey" ON public."DataDictionaryRelation" USING btree (id)`
- **DataDictionaryRelation_pkey**: `PRIMARY KEY (id)`
- **DataDictionaryRelation_sourceEntityId_active_idx**: `CREATE INDEX "DataDictionaryRelation_sourceEntityId_active_idx" ON public."DataDictionaryRelation" USING btree ("sourceEntityId", active)`
- **DataDictionaryRelation_sourceEntityId_fkey**: `FOREIGN KEY ("sourceEntityId") REFERENCES "DataDictionaryEntity"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **DataDictionaryRelation_sourceEntityId_name_key**: `CREATE UNIQUE INDEX "DataDictionaryRelation_sourceEntityId_name_key" ON public."DataDictionaryRelation" USING btree ("sourceEntityId", name)`
- **DataDictionaryRelation_sourceEntityId_physicalKey_key**: `CREATE UNIQUE INDEX "DataDictionaryRelation_sourceEntityId_physicalKey_key" ON public."DataDictionaryRelation" USING btree ("sourceEntityId", "physicalKey")`
- **DataDictionaryRelation_sourceFieldId_fkey**: `FOREIGN KEY ("sourceFieldId") REFERENCES "DataDictionaryField"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **DataDictionaryRelation_sourceFieldId_idx**: `CREATE INDEX "DataDictionaryRelation_sourceFieldId_idx" ON public."DataDictionaryRelation" USING btree ("sourceFieldId")`
- **DataDictionaryRelation_targetEntityId_active_idx**: `CREATE INDEX "DataDictionaryRelation_targetEntityId_active_idx" ON public."DataDictionaryRelation" USING btree ("targetEntityId", active)`
- **DataDictionaryRelation_targetEntityId_fkey**: `FOREIGN KEY ("targetEntityId") REFERENCES "DataDictionaryEntity"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **DataDictionaryRelation_targetFieldId_fkey**: `FOREIGN KEY ("targetFieldId") REFERENCES "DataDictionaryField"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **DataDictionaryRelation_targetFieldId_idx**: `CREATE INDEX "DataDictionaryRelation_targetFieldId_idx" ON public."DataDictionaryRelation" USING btree ("targetFieldId")`
