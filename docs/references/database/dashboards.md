# Banco: dashboards

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [public.Dashboard](#publicdashboard)
- [public.DashboardComponent](#publicdashboardcomponent)
- [public.DashboardLauncher](#publicdashboardlauncher)
- [public.DashboardLevel](#publicdashboardlevel)
- [public.DashboardVersion](#publicdashboardversion)
- [public.LauncherMenuSection](#publiclaunchermenusection)

## public.Dashboard

Identidade do dashboard, fonte de dados e regra de acesso.

Responsável: **API e Web de Dashboards** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/dashboards.json).

Mantido pelo Dashboard Builder e publicação de menus. Alterações devem respeitar rascunhos, versões publicadas e permissões derivadas.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| key | text | não | — | — | INTERNAL | Chave lógica estável usada para identificar a configuração. | Não aceita NULL. |
| name | text | não | — | — | INTERNAL | Nome de apresentação do registro. | Não aceita NULL. |
| description | text | sim | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| dataSource | "DataDictionarySource" | não | — | — | INTERNAL | Fonte de consulta selecionada para o relatório, dashboard ou componente. | Não aceita NULL. |
| active | boolean | não | true | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| controlAccess | boolean | não | true | — | INTERNAL | Habilita exigência de permissão específica para acessar a publicação. | Não aceita NULL. |
| permissionCode | text | não | — | — | INTERNAL | Código funcional exigido para acesso ao recurso. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de Dashboard

- **Dashboard_active_name_idx**: `CREATE INDEX "Dashboard_active_name_idx" ON public."Dashboard" USING btree (active, name)`
- **Dashboard_key_key**: `CREATE UNIQUE INDEX "Dashboard_key_key" ON public."Dashboard" USING btree (key)`
- **Dashboard_permissionCode_key**: `CREATE UNIQUE INDEX "Dashboard_permissionCode_key" ON public."Dashboard" USING btree ("permissionCode")`
- **Dashboard_pkey**: `CREATE UNIQUE INDEX "Dashboard_pkey" ON public."Dashboard" USING btree (id)`
- **Dashboard_pkey**: `PRIMARY KEY (id)`

## public.DashboardComponent

Componente posicionado em um nível: consulta, campos, configuração visual e eventos.

Responsável: **API e Web de Dashboards** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/dashboards.json).

Mantido pelo Dashboard Builder e publicação de menus. Alterações devem respeitar rascunhos, versões publicadas e permissões derivadas.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| levelId | uuid | não | — | — | INTERNAL | Nível do dashboard que contém o componente. | Não aceita NULL. |
| key | text | não | — | — | INTERNAL | Chave lógica estável usada para identificar a configuração. | Não aceita NULL. |
| title | text | não | — | — | INTERNAL | Título apresentado no recurso, mensagem ou componente. | Não aceita NULL. |
| type | "DashboardComponentType" | não | — | — | INTERNAL | Discriminador do tipo do recurso no respectivo domínio. | Não aceita NULL. |
| sortOrder | integer | não | 0 | — | INTERNAL | Ordem de apresentação ou processamento dentro do agrupamento pai. | Não aceita NULL. |
| width | integer | não | 12 | — | INTERNAL | Dimensão do elemento no layout do documento/dashboard, nas unidades definidas pelo editor. | Não aceita NULL. |
| sqlText | text | não | ''::text | — | RESTRICTED | Consulta ou script SQL configurado; pode revelar estrutura de integração e exige acesso restrito. | Não aceita NULL. |
| text | text | não | ''::text | — | INTERNAL | Conteúdo textual apresentado pelo componente do dashboard. | Não aceita NULL. |
| fields | jsonb | não | — | — | INTERNAL | Definições de campos disponibilizados pelo componente ou relatório. | Não aceita NULL. |
| x | integer | não | 0 | — | INTERNAL | Posição do elemento no sistema de coordenadas do layout. | Não aceita NULL. |
| y | integer | não | 0 | — | INTERNAL | Posição do elemento no sistema de coordenadas do layout. | Não aceita NULL. |
| height | integer | não | 260 | — | INTERNAL | Dimensão do elemento no layout do documento/dashboard, nas unidades definidas pelo editor. | Não aceita NULL. |
| dataSource | "DataDictionarySource" | sim | — | — | INTERNAL | Fonte de consulta selecionada para o relatório, dashboard ou componente. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| tableConfig | jsonb | não | '{}'::jsonb | — | INTERNAL | Configuração declarativa de colunas, formato e comportamento da tabela do dashboard. | Não aceita NULL. |
| textConfig | jsonb | não | '{}'::jsonb | — | INTERNAL | Configuração de conteúdo e estilo do componente textual do dashboard. | Não aceita NULL. |
| events | jsonb | sim | — | — | INTERNAL | Configuração declarativa de interações e navegação entre níveis do dashboard. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |

### Chaves, restrições e índices de DashboardComponent

- **DashboardComponent_levelId_fkey**: `FOREIGN KEY ("levelId") REFERENCES "DashboardLevel"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **DashboardComponent_levelId_key_key**: `CREATE UNIQUE INDEX "DashboardComponent_levelId_key_key" ON public."DashboardComponent" USING btree ("levelId", key)`
- **DashboardComponent_levelId_sortOrder_idx**: `CREATE INDEX "DashboardComponent_levelId_sortOrder_idx" ON public."DashboardComponent" USING btree ("levelId", "sortOrder")`
- **DashboardComponent_pkey**: `CREATE UNIQUE INDEX "DashboardComponent_pkey" ON public."DashboardComponent" USING btree (id)`
- **DashboardComponent_pkey**: `PRIMARY KEY (id)`

## public.DashboardLauncher

Atalho de menu para dashboard, com parâmetros predefinidos e palavras de busca.

Responsável: **API e Web de Dashboards** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/dashboards.json).

Mantido pelo Dashboard Builder e publicação de menus. Alterações devem respeitar rascunhos, versões publicadas e permissões derivadas.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| dashboardId | uuid | não | — | — | INTERNAL | Identidade estável do dashboard, independente de sua versão. | Não aceita NULL. |
| label | text | não | — | — | INTERNAL | Rótulo amigável usado na interface. | Não aceita NULL. |
| parentMenuKey | text | não | — | — | INTERNAL | Chave da seção pai do atalho ou agrupamento do menu. | Não aceita NULL. |
| iconKey | text | não | 'analytics'::text | — | INTERNAL | Identificador do ícone previsto pelo catálogo da interface. | Não aceita NULL. |
| sortOrder | integer | não | 0 | — | INTERNAL | Ordem de apresentação ou processamento dentro do agrupamento pai. | Não aceita NULL. |
| enabled | boolean | não | true | — | INTERNAL | Habilita o recurso ou sua execução automática. | Não aceita NULL. |
| parameterPreset | jsonb | sim | — | — | INTERNAL | Valores predefinidos dos parâmetros usados ao abrir o atalho. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| keywords | text[] | sim | ARRAY[]::text[] | — | INTERNAL | Palavras auxiliares para localizar o atalho na busca. | A migration permite NULL fisicamente, enquanto o schema Prisma declara String[] com default []. Preservado o DDL existente; validar o consumidor antes de alinhar esses contratos. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de DashboardLauncher

- **DashboardLauncher_dashboardId_enabled_idx**: `CREATE INDEX "DashboardLauncher_dashboardId_enabled_idx" ON public."DashboardLauncher" USING btree ("dashboardId", enabled)`
- **DashboardLauncher_dashboardId_fkey**: `FOREIGN KEY ("dashboardId") REFERENCES "Dashboard"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **DashboardLauncher_parentMenuKey_enabled_sortOrder_idx**: `CREATE INDEX "DashboardLauncher_parentMenuKey_enabled_sortOrder_idx" ON public."DashboardLauncher" USING btree ("parentMenuKey", enabled, "sortOrder")`
- **DashboardLauncher_pkey**: `CREATE UNIQUE INDEX "DashboardLauncher_pkey" ON public."DashboardLauncher" USING btree (id)`
- **DashboardLauncher_pkey**: `PRIMARY KEY (id)`

## public.DashboardLevel

Nível navegável de uma versão do dashboard e seus argumentos.

Responsável: **API e Web de Dashboards** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/dashboards.json).

Mantido pelo Dashboard Builder e publicação de menus. Alterações devem respeitar rascunhos, versões publicadas e permissões derivadas.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| versionId | uuid | não | — | — | INTERNAL | Versão do dashboard à qual pertence o nível. | Não aceita NULL. |
| key | text | não | — | — | INTERNAL | Chave lógica estável usada para identificar a configuração. | Não aceita NULL. |
| name | text | não | — | — | INTERNAL | Nome de apresentação do registro. | Não aceita NULL. |
| sortOrder | integer | não | 0 | — | INTERNAL | Ordem de apresentação ou processamento dentro do agrupamento pai. | Não aceita NULL. |
| arguments | jsonb | não | '[]'::jsonb | — | INTERNAL | Argumentos aceitos pelo nível navegável do dashboard. | Não aceita NULL. |

### Chaves, restrições e índices de DashboardLevel

- **DashboardLevel_pkey**: `CREATE UNIQUE INDEX "DashboardLevel_pkey" ON public."DashboardLevel" USING btree (id)`
- **DashboardLevel_pkey**: `PRIMARY KEY (id)`
- **DashboardLevel_versionId_fkey**: `FOREIGN KEY ("versionId") REFERENCES "DashboardVersion"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **DashboardLevel_versionId_key_key**: `CREATE UNIQUE INDEX "DashboardLevel_versionId_key_key" ON public."DashboardLevel" USING btree ("versionId", key)`
- **DashboardLevel_versionId_sortOrder_idx**: `CREATE INDEX "DashboardLevel_versionId_sortOrder_idx" ON public."DashboardLevel" USING btree ("versionId", "sortOrder")`

## public.DashboardVersion

Versão rascunho/publicada do dashboard e contrato dos parâmetros.

Responsável: **API e Web de Dashboards** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/dashboards.json).

Mantido pelo Dashboard Builder e publicação de menus. Alterações devem respeitar rascunhos, versões publicadas e permissões derivadas.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| dashboardId | uuid | não | — | — | INTERNAL | Identidade estável do dashboard, independente de sua versão. | Não aceita NULL. |
| version | integer | não | — | — | INTERNAL | Número da versão funcional do recurso. | Não aceita NULL. |
| status | "DashboardVersionStatus" | não | 'DRAFT'::"DashboardVersionStatus" | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| revision | integer | não | 1 | — | INTERNAL | Revisão usada para detectar alteração concorrente ou identificar um snapshot. | Não aceita NULL. |
| parameters | jsonb | não | — | — | RESTRICTED | Contrato ou valores de parâmetros do recurso/execução; revisar dados sensíveis antes de compartilhar. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| publishedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante de publicação do recurso ou artefato. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |

### Chaves, restrições e índices de DashboardVersion

- **DashboardVersion_dashboardId_fkey**: `FOREIGN KEY ("dashboardId") REFERENCES "Dashboard"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **DashboardVersion_dashboardId_status_version_idx**: `CREATE INDEX "DashboardVersion_dashboardId_status_version_idx" ON public."DashboardVersion" USING btree ("dashboardId", status, version)`
- **DashboardVersion_dashboardId_version_key**: `CREATE UNIQUE INDEX "DashboardVersion_dashboardId_version_key" ON public."DashboardVersion" USING btree ("dashboardId", version)`
- **DashboardVersion_one_draft**: `CREATE UNIQUE INDEX "DashboardVersion_one_draft" ON public."DashboardVersion" USING btree ("dashboardId") WHERE (status = 'DRAFT'::"DashboardVersionStatus")`
- **DashboardVersion_pkey**: `CREATE UNIQUE INDEX "DashboardVersion_pkey" ON public."DashboardVersion" USING btree (id)`
- **DashboardVersion_pkey**: `PRIMARY KEY (id)`

## public.LauncherMenuSection

Seção compartilhada da árvore de destinos de relatórios e dashboards; a consulta retorna todas as seções ao usuário autenticado.

Responsável: **API e Web de Relatórios e Dashboards** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/dashboards.json).

Mantida por launcher-menu/sections com reports:manter ou dashboards:manter. A exclusão recusa filhos e lançadores vinculados, inclusive desabilitados; as chaves de pai são vínculos lógicos sem FK.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | UUID da seção; a criação HTTP gera o identificador e a chave menu-section:UUID. | Não aceita NULL. |
| key | text | não | — | — | INTERNAL | Chave única e estável menu-section:UUID, referenciada por seções filhas e lançadores de relatórios/dashboards; o PATCH não a altera. | Não aceita NULL. |
| parentMenuKey | text | sim | — | — | INTERNAL | Chave de destino estático ou de outra LauncherMenuSection. O serviço valida existência e ciclos na mudança de pai; não há FK física para essa coluna. | Seção na raiz do menu, sem agrupamento pai. Na escrita HTTP, null ou texto vazio escolhe a raiz; omitir no PATCH preserva o pai. |
| label | text | não | — | — | INTERNAL | Nome mostrado no menu; a escrita HTTP remove espaços das pontas, recusa texto vazio e limita a entrada a 160 caracteres. | Não aceita NULL. |
| iconKey | text | não | 'assessment'::text | — | INTERNAL | Chave textual de ícone. A escrita HTTP valida o catálogo de seis ícones; a coluna não é enum e pode conter texto legado fora desse catálogo. | Não aceita NULL. |
| sortOrder | integer | não | 0 | — | INTERNAL | Inteiro de ordenação; a listagem ordena por este valor e depois pelo nome. A escrita HTTP aceita de -10000 a 10000; o banco não impõe esse intervalo. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de LauncherMenuSection

- **LauncherMenuSection_key_key**: `CREATE UNIQUE INDEX "LauncherMenuSection_key_key" ON public."LauncherMenuSection" USING btree (key)`
- **LauncherMenuSection_parentMenuKey_sortOrder_idx**: `CREATE INDEX "LauncherMenuSection_parentMenuKey_sortOrder_idx" ON public."LauncherMenuSection" USING btree ("parentMenuKey", "sortOrder")`
- **LauncherMenuSection_pkey**: `CREATE UNIQUE INDEX "LauncherMenuSection_pkey" ON public."LauncherMenuSection" USING btree (id)`
- **LauncherMenuSection_pkey**: `PRIMARY KEY (id)`
