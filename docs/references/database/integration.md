# Banco: integration

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [pdtconnect.manual_cost_center_type_receipts](#pdtconnectmanual_cost_center_type_receipts)
- [pdtconnect.mobile_event_receipts](#pdtconnectmobile_event_receipts)
- [pdtconnect.sankhya_cost_center_type_receipts](#pdtconnectsankhya_cost_center_type_receipts)
- [pdtconnect.top_restricao](#pdtconnecttop_restricao)
- [pdtconnect.top_tipmov](#pdtconnecttop_tipmov)
- [pdtconnect.top_tiporestricao](#pdtconnecttop_tiporestricao)

## pdtconnect.manual_cost_center_type_receipts

Recibos de criação manual de tipos de rateio com Idempotency-Key. Vinculam cada tentativa ao autor, ao conteúdo normalizado e aos identificadores do cadastro.

Responsável: **API de Centros de Custo** · Classificação: **PERSONAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/integration.json).

O bootstrap cria a tabela auxiliar no VRMaster. O recibo nasce com o cabeçalho e recebe o ID do PDT na confirmação dos itens. Mantido sem expiração automática para reconhecer reenvios tardios. Restaurar com os tipos e itens do ERP.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| request_id | uuid | não | — | sim | INTERNAL | UUID v4 gerado pelo cliente para uma inclusão. É único no banco da integração e continua o mesmo nos reenvios. | Não aceita NULL. |
| user_id | integer | não | — | — | PERSONAL | ID do usuário do PDT autenticado na criação. O servidor recusa reutilização da chave por outro autor. | Não aceita NULL. |
| request_sha256 | text | não | — | — | INTERNAL | Resumo SHA-256 dos campos normalizados do cadastro e da lista ordenada de itens. Identifica divergências sem armazenar a requisição completa. | Não aceita NULL. |
| vr_type_id | integer | não | — | — | INTERNAL | ID do cabeçalho tipocentrocusto reservado na transação que cria este recibo. Único entre recibos de criação manual. | Não aceita NULL. |
| pdt_started_at | timestamp with time zone | sim | — | — | INTERNAL | Momento em que a API reservou a única tentativa de gravação local, antes de chamar o Prisma. Se faltar a confirmação dos itens, exige conciliação mesmo sem vínculo local. | A API ainda não iniciou a gravação no PDT. O cabeçalho reservado pode ser retomado após conferência. |
| pdt_type_id | integer | sim | — | — | INTERNAL | ID local de CostCenterType confirmado na transação que grava os itens no VRMaster. | A transação dos itens ainda não foi confirmada pelo recibo. O cadastro pode já existir no PDT. |
| created_at | timestamp with time zone | não | now() | — | INTERNAL | Início da transação que reservou o ID no VRMaster, independente da conclusão posterior. | Não aceita NULL. |

### Chaves, restrições e índices de manual_cost_center_type_receipts

- **manual_cost_center_type_receipts_pkey**: `CREATE UNIQUE INDEX manual_cost_center_type_receipts_pkey ON pdtconnect.manual_cost_center_type_receipts USING btree (request_id)`
- **manual_cost_center_type_receipts_pkey**: `PRIMARY KEY (request_id)`
- **manual_cost_center_type_receipts_vr_type_id_key**: `CREATE UNIQUE INDEX manual_cost_center_type_receipts_vr_type_id_key ON pdtconnect.manual_cost_center_type_receipts USING btree (vr_type_id)`
- **manual_cost_center_type_receipts_vr_type_id_key**: `UNIQUE (vr_type_id)`

## pdtconnect.mobile_event_receipts

Recibos idempotentes de eventos Mobile. O serviço coordena recibo e efeitos de negócio na mesma transação ERP; event_id mantém a identidade do reenvio, enquanto receipt_id identifica o processamento no servidor.

Responsável: **API de Integração VRMaster** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/integration.json).

Criado idempotentemente pelo bootstrap no schema pdtconnect do PostgreSQL ERP, sem apagar recibos existentes. Estrutura e recibos pertencem ao PDT; não gerenciar tabelas nativas do ERP. Esta referência não define prazo de retenção.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| receipt_id | text | não | — | sim | INTERNAL | Identificador de processamento gerado pelo servidor e retornado no ACK; distinto do event_id estável do cliente. | Não aceita NULL. |
| event_id | uuid | não | — | — | INTERNAL | UUID estável do evento lógico, reutilizado em retries. A unicidade nesta tabela não é composta com loja, usuário ou instalação. | Não aceita NULL. |
| event_type | character varying(120) | não | — | — | INTERNAL | Discriminador usado para resolver o processor operacional; tipo sem processor é registrado como erro permanente. | Não aceita NULL. |
| aggregate_type | character varying(120) | sim | — | — | INTERNAL | Tipo do agregado de negócio ao qual pertence o evento. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| aggregate_key | character varying(255) | sim | — | — | INTERNAL | Referência do agregado transmitida pelo cliente para rastreio; não substitui event_id na deduplicação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| store_id | integer | sim | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Loja não informada no envelope; o processor do domínio decide se ela é obrigatória para executar o evento. |
| user_id | integer | não | — | — | INTERNAL | ID do usuário PDT fornecido ao serviço pelo chamador autorizado. Não é o codigoUsuarioVrMaster utilizado nos logs do ERP. | Não aceita NULL. |
| device_id | character varying(120) | sim | — | — | INTERNAL | Identificador de instalação recebido em event.deviceId, inclusive texto de consumidores legados; não é a PK MobileDevice.id. | Consumidor não informou a identidade da instalação no evento legado. |
| schema_version | integer | não | — | — | INTERNAL | Versão do formato do documento, evento ou layout serializado. | Não aceita NULL. |
| payload_hash | character varying(64) | não | — | — | RESTRICTED | SHA-256 do envelope canônico calculado pelo serviço para detectar reuso divergente de event_id; não é credencial nem assinatura de autorização. | Não aceita NULL. |
| request_payload_json | jsonb | não | — | — | RESTRICTED | Envelope completo recebido, serializado com payload e identidades; pode conter dados pessoais e operacionais e não deve ser copiado para logs abertos. | Não aceita NULL. |
| response_payload_json | jsonb | sim | — | — | RESTRICTED | Resultado serializado do processor concluído; o ACK externo é construído separadamente pelo serviço. | Nenhum resultado do processor persistido para este recibo, inclusive estados de erro e registros legados. |
| status | character varying(32) | não | — | — | INTERNAL | Estado do recibo mantido pelo serviço: processing, processed, temporary_error ou permanent_error. duplicate é status de ACK, não estado persistido. | Não aceita NULL. |
| error_code | character varying(120) | sim | — | — | INTERNAL | Código estável da falha para tratamento e diagnóstico. | Sem código de erro persistido neste recibo. |
| error_message | text | sim | — | — | RESTRICTED | Mensagem diagnóstica da falha; pode conter contexto operacional e requer revisão antes de compartilhar. | Sem mensagem de erro persistida neste recibo. |
| processed_at | timestamp with time zone | sim | — | — | INTERNAL | Instante em que o servidor confirmou o processamento. | Sem confirmação de processamento bem-sucedido registrada; consultar status e updated_at para tentativas com falha. |
| created_at | timestamp with time zone | não | now() | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | timestamp with time zone | não | now() | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de mobile_event_receipts

- **idx_mobile_event_receipts_status**: `CREATE INDEX idx_mobile_event_receipts_status ON pdtconnect.mobile_event_receipts USING btree (status, updated_at DESC)`
- **idx_mobile_event_receipts_user_store**: `CREATE INDEX idx_mobile_event_receipts_user_store ON pdtconnect.mobile_event_receipts USING btree (user_id, store_id, created_at DESC)`
- **mobile_event_receipts_pkey**: `CREATE UNIQUE INDEX mobile_event_receipts_pkey ON pdtconnect.mobile_event_receipts USING btree (receipt_id)`
- **mobile_event_receipts_pkey**: `PRIMARY KEY (receipt_id)`
- **uq_mobile_event_receipts_event_id**: `CREATE UNIQUE INDEX uq_mobile_event_receipts_event_id ON pdtconnect.mobile_event_receipts USING btree (event_id)`

## pdtconnect.sankhya_cost_center_type_receipts

Comprova a criação de um tipo de rateio e seus itens no VRMaster para um código Sankhya. Permite retomar o vínculo no PDT após uma interrupção.

Responsável: **API de Centros de Custo** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/integration.json).

O bootstrap cria a estrutura no schema auxiliar do ERP. Cada recibo é inserido na mesma transação da cópia e permanece após a associação no PDT. Sem expiração automática. Restaurar junto com os tipos e itens do VRMaster.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| codcencus | integer | não | — | sim | INTERNAL | Código de centro do Sankhya. Identifica uma importação por banco VRMaster, compartilhada pela Web e pela rotina agendada. | Não aceita NULL. |
| vr_type_id | integer | não | — | — | INTERNAL | ID único do cabeçalho criado em tipocentrocusto no VRMaster. Corresponde a id_costcentertype_vr no PDT. | Não aceita NULL. |
| copy_sha256 | text | não | — | — | INTERNAL | Resumo SHA-256 da entrada Sankhya e da cópia ordenada no ERP. Permite detectar divergência na retomada sem guardar o conteúdo no recibo. | Não aceita NULL. |
| created_at | timestamp with time zone | não | now() | — | INTERNAL | Instante de início da transação ERP que gravou o recibo. A conclusão no PDT é verificada pelo vínculo local. | Não aceita NULL. |

### Chaves, restrições e índices de sankhya_cost_center_type_receipts

- **sankhya_cost_center_type_receipts_pkey**: `CREATE UNIQUE INDEX sankhya_cost_center_type_receipts_pkey ON pdtconnect.sankhya_cost_center_type_receipts USING btree (codcencus)`
- **sankhya_cost_center_type_receipts_pkey**: `PRIMARY KEY (codcencus)`
- **sankhya_cost_center_type_receipts_vr_type_id_key**: `CREATE UNIQUE INDEX sankhya_cost_center_type_receipts_vr_type_id_key ON pdtconnect.sankhya_cost_center_type_receipts USING btree (vr_type_id)`
- **sankhya_cost_center_type_receipts_vr_type_id_key**: `UNIQUE (vr_type_id)`

## pdtconnect.top_restricao

Permissão ou bloqueio de tipo de operação por movimento e dimensão. Usa código ou série de forma mutuamente exclusiva.

Responsável: **API de Integração VRMaster** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/integration.json).

Criado idempotentemente pelo bootstrap da integração no schema pdtconnect do PostgreSQL ERP. Estrutura e recibos pertencem ao PDT; não gerenciar tabelas nativas do ERP.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| codtipoper | integer | não | — | — | INTERNAL | Código do tipo de operação na integração ERP. | Não aceita NULL. |
| id_tipmov | integer | não | — | — | INTERNAL | Tipo de movimento relacionado ao domínio top_tipmov. | Não aceita NULL. |
| id_tiporestricao | integer | não | — | — | INTERNAL | Dimensão de restrição relacionada ao domínio top_tiporestricao. | Não aceita NULL. |
| codcolrest | integer | sim | — | — | INTERNAL | Código do elemento restringido na dimensão escolhida; mutuamente exclusivo com serie. | Restrição identificada por série; o CHECK exige serie preenchida quando codcolrest está ausente. |
| serie | character varying(50) | sim | — | — | INTERNAL | Série restringida; mutuamente exclusiva com codcolrest. | Restrição identificada por código; o CHECK exige codcolrest preenchido quando serie está ausente. |
| restricao | character(1) | não | — | — | INTERNAL | S/N indicando a configuração de restrição conforme regra do tipo de operação. | Não aceita NULL. |

### Chaves, restrições e índices de top_restricao

- **ck_top_restricao_codcolrest_xor_serie**: `CHECK ((((codcolrest IS NOT NULL) AND (serie IS NULL)) OR ((codcolrest IS NULL) AND (serie IS NOT NULL))))`
- **ck_top_restricao_restricao**: `CHECK ((restricao = ANY (ARRAY['S'::bpchar, 'N'::bpchar])))`
- **fk_top_restricao_tipmov**: `FOREIGN KEY (id_tipmov) REFERENCES pdtconnect.top_tipmov(id)`
- **fk_top_restricao_tiporestricao**: `FOREIGN KEY (id_tiporestricao) REFERENCES pdtconnect.top_tiporestricao(id)`
- **uq_top_restricao_por_codcolrest**: `CREATE UNIQUE INDEX uq_top_restricao_por_codcolrest ON pdtconnect.top_restricao USING btree (codtipoper, id_tipmov, id_tiporestricao, codcolrest) WHERE (codcolrest IS NOT NULL)`
- **uq_top_restricao_por_serie**: `CREATE UNIQUE INDEX uq_top_restricao_por_serie ON pdtconnect.top_restricao USING btree (codtipoper, id_tipmov, id_tiporestricao, serie) WHERE (serie IS NOT NULL)`

## pdtconnect.top_tipmov

Domínio de movimentos usado nas restrições de tipos de operação: entrada, saída e despesa.

Responsável: **API de Integração VRMaster** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/integration.json).

Criado idempotentemente pelo bootstrap da integração no schema pdtconnect do PostgreSQL ERP. Estrutura e recibos pertencem ao PDT; não gerenciar tabelas nativas do ERP.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| descricao | character varying(255) | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |

### Chaves, restrições e índices de top_tipmov

- **top_tipmov_pkey**: `CREATE UNIQUE INDEX top_tipmov_pkey ON pdtconnect.top_tipmov USING btree (id)`
- **top_tipmov_pkey**: `PRIMARY KEY (id)`

## pdtconnect.top_tiporestricao

Domínio de restrições de tipo de operação: loja, fornecedor, produto, série, usuário e tipo de produto.

Responsável: **API de Integração VRMaster** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/integration.json).

Criado idempotentemente pelo bootstrap da integração no schema pdtconnect do PostgreSQL ERP. Estrutura e recibos pertencem ao PDT; não gerenciar tabelas nativas do ERP.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | integer | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| descricao | character varying(255) | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |

### Chaves, restrições e índices de top_tiporestricao

- **top_tiporestricao_pkey**: `CREATE UNIQUE INDEX top_tiporestricao_pkey ON pdtconnect.top_tiporestricao USING btree (id)`
- **top_tiporestricao_pkey**: `PRIMARY KEY (id)`
