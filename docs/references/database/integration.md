# Banco: integration

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [pdtconnect.mobile_event_receipts](#pdtconnectmobile_event_receipts)
- [pdtconnect.top_restricao](#pdtconnecttop_restricao)
- [pdtconnect.top_tipmov](#pdtconnecttop_tipmov)
- [pdtconnect.top_tiporestricao](#pdtconnecttop_tiporestricao)

## pdtconnect.mobile_event_receipts

Recibos idempotentes de eventos Mobile, payloads, processamento e resposta. Permite conciliar retry sem duplicar movimentos.

Responsável: **API de Integração VRMaster** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/integration.json).

Criado idempotentemente pelo bootstrap da integração no schema pdtconnect do PostgreSQL ERP. Estrutura e recibos pertencem ao PDT; não gerenciar tabelas nativas do ERP.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| receipt_id | text | não | — | sim | INTERNAL | Identificador do recibo de processamento retornado pelo servidor. | Não aceita NULL. |
| event_id | uuid | não | — | — | INTERNAL | Identificador estável do evento lógico, reutilizado em retries para evitar duplicação. | Não aceita NULL. |
| event_type | character varying(120) | não | — | — | INTERNAL | Discriminador do evento de negócio, autenticação ou auditoria. | Não aceita NULL. |
| aggregate_type | character varying(120) | sim | — | — | INTERNAL | Tipo do agregado de negócio ao qual pertence o evento. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| aggregate_key | character varying(255) | sim | — | — | INTERNAL | Chave estável do agregado usado na coordenação da transmissão. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| store_id | integer | sim | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| user_id | integer | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| device_id | character varying(120) | sim | — | — | INTERNAL | Dispositivo relacionado; a representação depende do contrato e da chave da tabela de destino. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| schema_version | integer | não | — | — | INTERNAL | Versão do formato do documento, evento ou layout serializado. | Não aceita NULL. |
| payload_hash | character varying(64) | não | — | — | RESTRICTED | Resumo do payload usado para verificar consistência e idempotência. | Não aceita NULL. |
| request_payload_json | jsonb | não | — | — | RESTRICTED | Payload serializado da requisição/evento; pode conter dados pessoais e operacionais. | Não aceita NULL. |
| response_payload_json | jsonb | sim | — | — | RESTRICTED | Resposta serializada recebida do processamento; conteúdo de acesso restrito. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| status | character varying(32) | não | — | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| error_code | character varying(120) | sim | — | — | INTERNAL | Código estável da falha para tratamento e diagnóstico. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| error_message | text | sim | — | — | INTERNAL | Mensagem diagnóstica da falha; pode conter contexto operacional e requer revisão antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| processed_at | timestamp with time zone | sim | — | — | INTERNAL | Instante em que o servidor confirmou o processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| created_at | timestamp with time zone | não | now() | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | timestamp with time zone | não | now() | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de mobile_event_receipts

- **idx_mobile_event_receipts_status**: `CREATE INDEX idx_mobile_event_receipts_status ON pdtconnect.mobile_event_receipts USING btree (status, updated_at DESC)`
- **idx_mobile_event_receipts_user_store**: `CREATE INDEX idx_mobile_event_receipts_user_store ON pdtconnect.mobile_event_receipts USING btree (user_id, store_id, created_at DESC)`
- **mobile_event_receipts_pkey**: `CREATE UNIQUE INDEX mobile_event_receipts_pkey ON pdtconnect.mobile_event_receipts USING btree (receipt_id)`
- **mobile_event_receipts_pkey**: `PRIMARY KEY (receipt_id)`
- **uq_mobile_event_receipts_event_id**: `CREATE UNIQUE INDEX uq_mobile_event_receipts_event_id ON pdtconnect.mobile_event_receipts USING btree (event_id)`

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
