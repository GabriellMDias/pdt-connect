# Enums PostgreSQL

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

## AnalysisDataType

Valores do contrato AnalysisDataType. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| string | Texto |
| int | Inteiro |
| decimal | Decimal |
| boolean | Booleano |
| date | Data sem horário |
| datetime | Data e hora |

Usado em: .

## AnalysisGranularity

Valores do contrato AnalysisGranularity. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| timestamp | Instante |
| day | Dia |
| month | Mês |

Usado em: .

## AppReleaseProduct

Valores do contrato AppReleaseProduct. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| PDT_MOBILE | Aplicativo PDT Mobile |
| PDT_DISPLAY | Aplicativo PDT Display |

Usado em: .

## DailyResultLineFormat

Valores do contrato DailyResultLineFormat. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| money | Valor monetário |
| percent | Percentual |

Usado em: .

## DailyResultLineSourceType

Valores do contrato DailyResultLineSourceType. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| DIRECT_FIELD | Campo direto da origem |
| PARTICIPATION | Cálculo por participação |
| SUM | Soma de linhas |
| GROUP | Agrupamento visual |
| DRE_VRMASTER | Linha vinculada à DRE do VRMaster |

Usado em: .

## DashboardComponentType

Valores do contrato DashboardComponentType. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| TABLE | Tabela |
| TEXT | Componente de texto do dashboard |

Usado em: .

## DashboardVersionStatus

Valores do contrato DashboardVersionStatus. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| DRAFT | Versão em edição |
| PUBLISHED | Publicação |

Usado em: .

## DataDictionaryLogicalType

Valores do contrato DataDictionaryLogicalType. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| TEXT | Conteúdo textual |
| INTEGER | Inteiro |
| DECIMAL | Decimal |
| BOOLEAN | Booleano |
| DATE | Data sem horário |
| DATETIME | Data e hora |
| TIME | Horário |
| UUID | Identificador UUID |
| MONEY | Valor monetário |
| PERCENT | Percentual |
| JSON | Documento JSON |

Usado em: .

## DataDictionaryObjectType

Valores do contrato DataDictionaryObjectType. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| TABLE | Tabela |
| VIEW | View |

Usado em: .

## DataDictionaryRelationType

Valores do contrato DataDictionaryRelationType. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| ONE_TO_ONE | Um para um |
| ONE_TO_MANY | Um para muitos |
| MANY_TO_ONE | Muitos para um |
| MANY_TO_MANY | Muitos para muitos |

Usado em: .

## DataDictionarySource

Valores do contrato DataDictionarySource. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| VRMASTER | Fonte PostgreSQL do VRMaster |
| PDT_CONNECT | Banco PostgreSQL próprio do PDT Connect |

Usado em: .

## DisplayLinkStatus

Valores do contrato DisplayLinkStatus. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| PENDING | Pendente |
| LINKED | Vinculado |
| UNLINKED | Sem vínculo |

Usado em: .

## DisplayMediaType

Valores do contrato DisplayMediaType. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| IMAGE | Imagem |
| VIDEO | Vídeo |

Usado em: .

## DisplayPlayerState

Valores do contrato DisplayPlayerState. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| STARTING | Player em inicialização |
| PLAYING | Reprodução em andamento |
| IDLE_NO_SCHEDULE | Sem programação vigente |
| IDLE_NO_VALID_MEDIA | Sem mídia válida disponível |

Usado em: .

## DisplayPlaylistScheduleType

Valores do contrato DisplayPlaylistScheduleType. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| SPECIFIC_PERIOD | Janela específica de data/hora local |
| WEEKLY | Recorrência semanal |
| WEEKLY_WITH_DATE_RANGE | Recorrência semanal limitada por datas locais |

Usado em: .

## DisplayProductListingStatus

Valores do contrato DisplayProductListingStatus. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| ACTIVE | Ativo |
| INACTIVE | Inativo |

Usado em: .

## DisplayScreenOrientation

Valores do contrato DisplayScreenOrientation. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| LANDSCAPE | Orientação horizontal |
| PORTRAIT | Orientação vertical |
| SQUARE | Proporção quadrada |
| UNKNOWN | Não informado ou não reconhecido |

Usado em: .

## DisplayTheme

Valores do contrato DisplayTheme. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| DEFAULT | Tema padrão |
| BAKERY | Tema padaria |
| ROTISSERIE | Tema rotisseria |
| PRODUCE | Tema hortifrúti |
| BUTCHERY | Tema açougue |

Usado em: .

## DisplayUpdaterState

Valores do contrato DisplayUpdaterState. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| IDLE | Sem atualização em andamento |
| AVAILABLE | Atualização disponível |
| DOWNLOADING | Download em andamento |
| READY | Pronto para instalação |
| ERROR | Falha |

Usado em: .

## DisplayWeatherState

Valores do contrato DisplayWeatherState. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| UPDATED | Atualização |
| CACHED | Clima reutilizado do cache |
| STALE_HIDDEN | Clima antigo ocultado |
| UNAVAILABLE | Clima indisponível |

Usado em: .

## MobileAppPlatform

Valores do contrato MobileAppPlatform. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| ANDROID | Plataforma Android |

Usado em: .

## MobileDeviceStatus

Valores do contrato MobileDeviceStatus. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| ACTIVE | Ativo |
| REVOKED | Revogado |
| BLOCKED | Bloqueado |

Usado em: .

## MonthlyResultConsolidationStatus

Valores do contrato MonthlyResultConsolidationStatus. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| NOT_CONSOLIDATED | Competência ainda não consolidada |
| CONSOLIDATED | Competência consolidada |
| REVERSED | Consolidação estornada |

Usado em: .

## OkrTargetPeriod

Valores do contrato OkrTargetPeriod. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| WEEKLY | Meta de período semanal |
| MONTHLY | Meta de período mensal |

Usado em: .

## ParameterScope

Valores do contrato ParameterScope. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| GLOBAL | Escopo global |
| STORE | Escopo por loja |
| BOTH | Admite escopo global e por loja |

Usado em: .

## ParameterType

Valores do contrato ParameterType. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| STRING | Texto |
| INT | Inteiro |
| BOOL | Booleano |
| DECIMAL | Decimal |
| JSON | Documento JSON |

Usado em: .

## PermissionSourceType

Valores do contrato PermissionSourceType. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| STATIC | Definição estática |
| REPORT | Permissão derivada de relatório |
| DASHBOARD | Permissão derivada de dashboard |

Usado em: .

## ReportEmailDeliveryStatus

Valores do contrato ReportEmailDeliveryStatus. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| RUNNING | Em execução |
| SUCCESS | Concluído com sucesso |
| FAILED | Concluído com falha |
| SKIPPED | Ignorado pelo fluxo |

Usado em: .

## ReportEmailErrorCategory

Valores do contrato ReportEmailErrorCategory. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| VALIDATION | Falha de validação |
| SQL | Falha na consulta SQL |
| TIMEOUT | Tempo limite excedido |
| PDF | Documento PDF |
| SMTP | Falha de entrega SMTP |
| INTERNAL | Falha interna |

Usado em: .

## ReportEmailFormat

Valores do contrato ReportEmailFormat. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| PDF | Documento PDF |

Usado em: .

## ReportExecutionStatus

Valores do contrato ReportExecutionStatus. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| RUNNING | Em execução |
| SUCCESS | Concluído com sucesso |
| FAILED | Concluído com falha |

Usado em: .

## ReportOutputType

Valores do contrato ReportOutputType. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| PREVIEW | Prévia interativa |
| PDF | Documento PDF |
| LAUNCHER | Execução pelo atalho publicado |
| SCHEDULED_EMAIL | Execução por envio agendado |

Usado em: .

## ReportScheduleParameterMode

Valores do contrato ReportScheduleParameterMode. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| STATIC | Valor fixo configurado na agenda |
| TODAY | Data de hoje |
| YESTERDAY | Data de ontem |
| START_OF_MONTH | Primeiro dia do mês |
| END_OF_MONTH | Último dia do mês |
| DAYS_AGO | Data calculada por deslocamento em dias |

Usado em: .

## ReportVersionStatus

Valores do contrato ReportVersionStatus. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| DRAFT | Versão em edição |
| PUBLISHED | Publicação |
| RETIRED | Versão retirada de uso |

Usado em: .

## ScheduledActionType

Valores do contrato ScheduledActionType. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| CODE_JOB | Ação registrada de código |
| REPORT_EMAIL | Envio de relatório por e-mail |

Usado em: .

## ScriptRunStatus

Valores do contrato ScriptRunStatus. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| SUCCESS | Concluído com sucesso |
| FAILED | Concluído com falha |
| SKIPPED | Ignorado pelo fluxo |
| RUNNING | Em execução |

Usado em: .

## ScriptScheduleType

Valores do contrato ScriptScheduleType. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| CRON | Expressão cron |
| INTERVAL | Intervalo em segundos |
| DAILY_AT | Horário diário |
| WEEKLY_AT | Dia e horário semanais |

Usado em: .

## SpedRuleAuditAction

Valores do contrato SpedRuleAuditAction. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| CREATED | Criação |
| UPDATED | Manutenção da regra registrada em auditoria |
| VERSION_CREATED | Criação de versão |
| PUBLISHED | Publicação de versão da regra |
| ACTIVATED | Ativação |
| DEACTIVATED | Desativação |
| DELETED | Exclusão |
| ARCHIVED | Arquivamento |
| GROUP_CHANGED | Troca de grupo |
| ROLLED_BACK | Retorno a versão anterior |
| MODE_CHANGED | Alteração de modo |

Usado em: .

## SpedRuleExecutionMode

Valores do contrato SpedRuleExecutionMode. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| OFFICIAL | Execução oficial que produz o resultado vigente |
| SHADOW | Execução paralela para comparação |
| DRY_RUN | Simulação de execução |

Usado em: .

## SpedRuleExecutionStatus

Valores do contrato SpedRuleExecutionStatus. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| PENDING | Pendente |
| RUNNING | Em execução |
| SUCCESS | Concluído com sucesso |
| FAILED | Concluído com falha |
| SKIPPED | Ignorado pelo fluxo |

Usado em: .

## SpedRuleKind

Valores do contrato SpedRuleKind. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| ITEM_PREDICATE | Predicado por item |
| LOOKUP_PREDICATE | Predicado com consulta auxiliar |
| AGGREGATE_RECONCILIATION | Conciliação por agregação |
| REPORT_PROJECTION | Projeção de relatório |
| FIXED_CODE | Implementação fixa em código |

Usado em: .

## SpedRuleOperationalMode

Valores do contrato SpedRuleOperationalMode. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| FIXED_ONLY | Somente implementação fixa |
| SHADOW | Execução paralela para comparação |
| CONFIGURABLE_OFFICIAL | Definição configurável oficial |
| DISABLED | Execução desabilitada |

Usado em: .

## SpedRuleSeverity

Valores do contrato SpedRuleSeverity. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| ERROR | Ocorrência classificada como erro |
| WARNING | Alerta |
| INFO | Informação |

Usado em: .

## SpedRuleSource

Valores do contrato SpedRuleSource. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| FIXED_CODE | Implementação fixa em código |
| CONFIGURABLE | Definição configurável |

Usado em: .

## SpedRuleVersionStatus

Valores do contrato SpedRuleVersionStatus. Usos e tipos físicos estão vinculados às colunas do catálogo.

| Valor | Significado |
| --- | --- |
| DRAFT | Versão em edição |
| PUBLISHED | Publicação |
| RETIRED | Versão retirada de uso |

Usado em: .
