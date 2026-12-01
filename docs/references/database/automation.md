# Banco: automation

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [public.CodeJob](#publiccodejob)
- [public.CodeJobRun](#publiccodejobrun)
- [public.DbScript](#publicdbscript)
- [public.DbScriptRun](#publicdbscriptrun)

## public.CodeJob

Ação de código agendável: handler, calendário, política de retry e notificações.

Responsável: **API de Automação** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/automation.json).

Mantido pela configuração do agendador e executores. Retry e concorrência seguem os serviços existentes. Históricos não possuem uma política geral de expurgo documentada.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"CodeJob_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| name | text | não | — | — | INTERNAL | Nome de apresentação do registro. | Não aceita NULL. |
| description | text | sim | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| handler | text | não | — | — | INTERNAL | Identificador do handler de código registrado na aplicação; não é código arbitrário executável. | Não aceita NULL. |
| enabled | boolean | não | true | — | INTERNAL | Habilita o recurso ou sua execução automática. | Não aceita NULL. |
| timezone | text | sim | 'America/Sao_Paulo'::text | — | INTERNAL | Fuso horário usado para interpretar a agenda ou exibição, conforme contrato do domínio. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| scheduleType | "ScriptScheduleType" | não | — | — | INTERNAL | Modalidade do agendamento; as configurações dependem do tipo escolhido. | Não aceita NULL. |
| cronExpression | text | sim | — | — | INTERNAL | Expressão cron interpretada pelo agendador no fuso configurado. | Não usa agenda CRON ou a expressão ainda não foi configurada. |
| intervalSeconds | integer | sim | — | — | INTERNAL | Intervalo entre disparos em segundos. | Não usa agenda INTERVAL ou o intervalo ainda não foi configurado. |
| dailyAtTime | text | sim | — | — | INTERNAL | Horário local do disparo diário. | Não usa agenda DAILY_AT ou o horário ainda não foi configurado. |
| weeklyWeekday | integer | sim | — | — | INTERNAL | Dia da semana selecionado para o disparo semanal. | Não usa agenda WEEKLY_AT ou este componente do agendamento ainda não foi configurado. |
| weeklyTime | text | sim | — | — | INTERNAL | Horário local do disparo semanal. | Não usa agenda WEEKLY_AT ou este componente do agendamento ainda não foi configurado. |
| lastStatus | "ScriptRunStatus" | sim | — | — | INTERNAL | Estado da última execução conhecida. | Nenhum resultado de execução registrado até o momento. |
| latestRunAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da execução mais recente conhecida. | Nenhuma execução registrada até o momento. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| notificarSucesso | boolean | não | false | — | INTERNAL | Habilita notificação no resultado indicado da execução. | Não aceita NULL. |
| notificarFalha | boolean | não | false | — | INTERNAL | Habilita notificação no resultado indicado da execução. | Não aceita NULL. |
| actionType | "ScheduledActionType" | não | 'CODE_JOB'::"ScheduledActionType" | — | INTERNAL | Tipo da ação agendada usado para selecionar sua configuração funcional. | Não aceita NULL. |
| maxAttempts | integer | não | 1 | — | INTERNAL | Limite de tentativas previsto para a ação. | Não aceita NULL. |
| retryDelaySeconds | integer | não | 60 | — | INTERNAL | Espera entre tentativas em segundos. | Não aceita NULL. |

### Chaves, restrições e índices de CodeJob

- **CodeJob_actionType_enabled_idx**: `CREATE INDEX "CodeJob_actionType_enabled_idx" ON public."CodeJob" USING btree ("actionType", enabled)`
- **CodeJob_pkey**: `CREATE UNIQUE INDEX "CodeJob_pkey" ON public."CodeJob" USING btree (id)`
- **CodeJob_pkey**: `PRIMARY KEY (id)`

## public.CodeJobRun

Execução de uma ação agendada e suas tentativas, duração e diagnóstico.

Responsável: **API de Automação** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/automation.json).

Mantido pela configuração do agendador e executores. Retry e concorrência seguem os serviços existentes. Históricos não possuem uma política geral de expurgo documentada.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"CodeJobRun_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| jobId | integer | não | — | — | INTERNAL | Ação/job ao qual pertence a configuração ou execução; consulte o tipo e a relação física. | Não aceita NULL. |
| status | "ScriptRunStatus" | não | — | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| source | text | não | — | — | INTERNAL | Origem dos dados, da configuração ou do disparo; valores pertencem ao domínio da tabela. | Não aceita NULL. |
| startedAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de início do processamento. | Não aceita NULL. |
| finishedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante de término do processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| durationMs | integer | sim | — | — | INTERNAL | Duração do processamento em milissegundos. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| log | jsonb | sim | — | — | RESTRICTED | Saída diagnóstica da execução; pode conter contexto de integração e não deve ser publicada sem revisão. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| error | text | sim | — | — | RESTRICTED | Diagnóstico da falha da execução; não divulgar dados sensíveis da origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| attemptCount | integer | não | 1 | — | INTERNAL | Número de tentativas de execução ou transmissão já registradas. | Não aceita NULL. |

### Chaves, restrições e índices de CodeJobRun

- **CodeJobRun_jobId_createdAt_idx**: `CREATE INDEX "CodeJobRun_jobId_createdAt_idx" ON public."CodeJobRun" USING btree ("jobId", "createdAt")`
- **CodeJobRun_jobId_fkey**: `FOREIGN KEY ("jobId") REFERENCES "CodeJob"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **CodeJobRun_pkey**: `CREATE UNIQUE INDEX "CodeJobRun_pkey" ON public."CodeJobRun" USING btree (id)`
- **CodeJobRun_pkey**: `PRIMARY KEY (id)`

## public.DbScript

Script SQL agendável da integração PostgreSQL, limites, transação e notificações. Conteúdo exige acesso restrito.

Responsável: **API de Automação** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/automation.json).

Mantido pela configuração do agendador e executores. Retry e concorrência seguem os serviços existentes. Históricos não possuem uma política geral de expurgo documentada.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"DbScript_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| name | text | não | — | — | INTERNAL | Nome de apresentação do registro. | Não aceita NULL. |
| description | text | sim | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| sqlText | text | não | — | — | RESTRICTED | Consulta ou script SQL configurado; pode revelar estrutura de integração e exige acesso restrito. | Não aceita NULL. |
| enabled | boolean | não | true | — | INTERNAL | Habilita o recurso ou sua execução automática. | Não aceita NULL. |
| scheduleType | "ScriptScheduleType" | não | 'CRON'::"ScriptScheduleType" | — | INTERNAL | Modalidade do agendamento; as configurações dependem do tipo escolhido. | Não aceita NULL. |
| cronExpression | text | sim | — | — | INTERNAL | Expressão cron interpretada pelo agendador no fuso configurado. | Não usa agenda CRON ou a expressão ainda não foi configurada. |
| intervalSeconds | integer | sim | — | — | INTERNAL | Intervalo entre disparos em segundos. | Não usa agenda INTERVAL ou o intervalo ainda não foi configurado. |
| timezone | text | não | 'America/Sao_Paulo'::text | — | INTERNAL | Fuso horário usado para interpretar a agenda ou exibição, conforme contrato do domínio. | Não aceita NULL. |
| timeoutSec | integer | não | 600 | — | INTERNAL | Tempo máximo permitido para execução do script em segundos. | Não aceita NULL. |
| wrapInTransaction | boolean | não | false | — | INTERNAL | Indica execução do script dentro de uma transação. | Não aceita NULL. |
| searchPath | text | sim | — | — | INTERNAL | Schemas PostgreSQL usados na resolução de nomes do script. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| lastStatus | "ScriptRunStatus" | sim | — | — | INTERNAL | Estado da última execução conhecida. | Nenhum resultado de execução registrado até o momento. |
| latestRunAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da execução mais recente conhecida. | Nenhuma execução registrada até o momento. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| notificarSucesso | boolean | não | false | — | INTERNAL | Habilita notificação no resultado indicado da execução. | Não aceita NULL. |
| notificarFalha | boolean | não | false | — | INTERNAL | Habilita notificação no resultado indicado da execução. | Não aceita NULL. |

### Chaves, restrições e índices de DbScript

- **DbScript_pkey**: `CREATE UNIQUE INDEX "DbScript_pkey" ON public."DbScript" USING btree (id)`
- **DbScript_pkey**: `PRIMARY KEY (id)`

## public.DbScriptRun

Execução de script SQL, origem do disparo, duração, linhas afetadas e diagnóstico.

Responsável: **API de Automação** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/automation.json).

Mantido pela configuração do agendador e executores. Retry e concorrência seguem os serviços existentes. Históricos não possuem uma política geral de expurgo documentada.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | nextval('"DbScriptRun_id_seq"'::regclass) | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| scriptId | integer | não | — | — | INTERNAL | Script SQL ao qual pertence a execução. | Não aceita NULL. |
| startedAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de início do processamento. | Não aceita NULL. |
| finishedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante de término do processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| status | "ScriptRunStatus" | não | — | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| rowsAffected | integer | sim | — | — | INTERNAL | Quantidade de linhas afetadas informada pelo executor SQL. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| error | text | sim | — | — | RESTRICTED | Diagnóstico da falha da execução; não divulgar dados sensíveis da origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| durationMs | integer | sim | — | — | INTERNAL | Duração do processamento em milissegundos. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| triggeredBy | text | sim | — | — | INTERNAL | Origem ou responsável pelo disparo da execução. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| appInstanceId | text | sim | — | — | INTERNAL | Identificador da instância da API que executou o script. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| log | text | sim | — | — | RESTRICTED | Saída diagnóstica da execução; pode conter contexto de integração e não deve ser publicada sem revisão. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |

### Chaves, restrições e índices de DbScriptRun

- **DbScriptRun_pkey**: `CREATE UNIQUE INDEX "DbScriptRun_pkey" ON public."DbScriptRun" USING btree (id)`
- **DbScriptRun_pkey**: `PRIMARY KEY (id)`
- **DbScriptRun_scriptId_fkey**: `FOREIGN KEY ("scriptId") REFERENCES "DbScript"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **DbScriptRun_scriptId_idx**: `CREATE INDEX "DbScriptRun_scriptId_idx" ON public."DbScriptRun" USING btree ("scriptId")`
