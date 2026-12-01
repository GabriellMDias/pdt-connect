# Banco: mobile

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [main.app_meta](#mainapp_meta)
- [main.auth_audit_events](#mainauth_audit_events)
- [main.auth_sessions](#mainauth_sessions)
- [main.auth_user_contexts](#mainauth_user_contexts)
- [main.auth_users](#mainauth_users)
- [main.balance_entries](#mainbalance_entries)
- [main.balance_headers](#mainbalance_headers)
- [main.breakage_entries](#mainbreakage_entries)
- [main.breakage_entry_dependencies](#mainbreakage_entry_dependencies)
- [main.breakage_reasons](#mainbreakage_reasons)
- [main.catalog_product_barcodes](#maincatalog_product_barcodes)
- [main.catalog_products](#maincatalog_products)
- [main.consumption_entries](#mainconsumption_entries)
- [main.consumption_reasons](#mainconsumption_reasons)
- [main.device_auth_state](#maindevice_auth_state)
- [main.exchange_entries](#mainexchange_entries)
- [main.exchange_reasons](#mainexchange_reasons)
- [main.home_favorites](#mainhome_favorites)
- [main.incoming_invoice_conferences](#mainincoming_invoice_conferences)
- [main.incoming_invoice_item_validities](#mainincoming_invoice_item_validities)
- [main.incoming_invoice_items](#mainincoming_invoice_items)
- [main.loss_entries](#mainloss_entries)
- [main.loss_entry_dependencies](#mainloss_entry_dependencies)
- [main.loss_reasons](#mainloss_reasons)
- [main.master_stores](#mainmaster_stores)
- [main.offline_login_attempts](#mainoffline_login_attempts)
- [main.outgoing_invoice_conferences](#mainoutgoing_invoice_conferences)
- [main.outgoing_invoice_items](#mainoutgoing_invoice_items)
- [main.production_entries](#mainproduction_entries)
- [main.production_recipe_inputs](#mainproduction_recipe_inputs)
- [main.production_recipe_outputs](#mainproduction_recipe_outputs)
- [main.production_recipes](#mainproduction_recipes)
- [main.rupture_entries](#mainrupture_entries)
- [main.sync_jobs](#mainsync_jobs)
- [main.sync_outbox_events](#mainsync_outbox_events)
- [main.sync_runs](#mainsync_runs)
- [main.transmission_job_items](#maintransmission_job_items)
- [main.transmission_jobs](#maintransmission_jobs)
- [main.user_permission_scopes](#mainuser_permission_scopes)
- [main.user_preferences](#mainuser_preferences)

## main.app_meta

Metadados locais de bootstrap e sincronização, chave/valor; não é o histórico das migrations.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| key | TEXT | não | — | sim | INTERNAL | Chave lógica estável usada para identificar a configuração. | Não aceita NULL. |
| value | TEXT | não | — | — | INTERNAL | Valor textual do metadado local identificado pela chave; interpretado pelo consumidor daquela chave. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de app_meta

```sql
CREATE TABLE app_meta (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
```

### Chaves, restrições e índices de app_meta

- **sqlite_autoindex_app_meta_1**: `Índice automático da chave declarada no DDL.`

## main.auth_audit_events

Auditoria local de autenticação, sincronizável com o servidor.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | TEXT | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| event_type | TEXT | não | — | — | INTERNAL | Discriminador do evento de negócio, autenticação ou auditoria. | Não aceita NULL. |
| user_id | INTEGER | sim | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| details_json | TEXT | sim | — | — | INTERNAL | Detalhes serializados da auditoria de autenticação; não incluir segredos. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| synced_at | TEXT | sim | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |

### DDL de auth_audit_events

```sql
CREATE TABLE auth_audit_events (
        id TEXT PRIMARY KEY NOT NULL,
        event_type TEXT NOT NULL,
        user_id INTEGER,
        details_json TEXT,
        created_at TEXT NOT NULL,
        synced_at TEXT
      )
```

### Chaves, restrições e índices de auth_audit_events

- **idx_auth_audit_events_pending**: `CREATE INDEX idx_auth_audit_events_pending<br>        ON auth_audit_events (synced_at, created_at)`
- **sqlite_autoindex_auth_audit_events_1**: `Índice automático da chave declarada no DDL.`

## main.auth_sessions

Sessão local por usuário, modo online/offline e token enquanto válido.

Responsável: **PDT Mobile** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | PERSONAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| token | TEXT | sim | — | — | RESTRICTED | Credencial de sessão local; não publicar em logs ou documentação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| token_expires_at | TEXT | sim | — | — | RESTRICTED | Prazo final de validade da credencial ou token. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| mode | TEXT | não | — | — | INTERNAL | Modo de autenticação ou execução usado no contexto da tabela. | Não aceita NULL. |
| last_login_at | TEXT | não | — | — | PERSONAL | Instante do último login reconhecido. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de auth_sessions

```sql
CREATE TABLE auth_sessions (
        id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
        user_id INTEGER NOT NULL,
        token TEXT,
        token_expires_at TEXT,
        mode TEXT NOT NULL CHECK (mode IN ('online', 'offline')),
        last_login_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES auth_users(id) ON DELETE CASCADE
      )
```

### Relações de auth_sessions

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de auth_sessions

- **idx_auth_sessions_user_id**: `CREATE INDEX idx_auth_sessions_user_id<br>        ON auth_sessions (user_id)`

## main.auth_user_contexts

Contexto funcional sincronizado do usuário e correspondência com usuário do ERP.

Responsável: **PDT Mobile** · Classificação: **PERSONAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| user_id | INTEGER | não | — | sim | PERSONAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| name | TEXT | não | — | — | PERSONAL | Nome de apresentação do registro. | Não aceita NULL. |
| email | TEXT | sim | — | — | PERSONAL | Endereço de e-mail do usuário; dado pessoal. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| active_status | INTEGER | não | 1 | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| notify_cost_center_type | INTEGER | não | 0 | — | INTERNAL | Preferência de notificação relacionada à configuração de tipos de rateio. | Não aceita NULL. |
| codigo_usuario_vr_master | INTEGER | sim | — | — | INTERNAL | Código correspondente do usuário no VRMaster. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| synced_at | TEXT | não | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de auth_user_contexts

```sql
CREATE TABLE auth_user_contexts (
        user_id INTEGER PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        email TEXT,
        active_status INTEGER NOT NULL DEFAULT 1,
        notify_cost_center_type INTEGER NOT NULL DEFAULT 0,
        codigo_usuario_vr_master INTEGER,
        synced_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
      )
```

### Relações de auth_user_contexts

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

## main.auth_users

Cache de usuários autorizados para login offline e verificadores de credencial. Nunca armazenar senha em texto.

Responsável: **PDT Mobile** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| name | TEXT | não | — | — | PERSONAL | Nome de apresentação do registro. | Não aceita NULL. |
| email | TEXT | sim | — | — | PERSONAL | Endereço de e-mail do usuário; dado pessoal. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| login | TEXT | não | — | — | PERSONAL | Login utilizado na autenticação do usuário. | Não aceita NULL. |
| login_normalized | TEXT | não | — | — | PERSONAL | Login normalizado usado na comparação e no controle de bloqueios locais. | Não aceita NULL. |
| password_hash | TEXT | não | — | — | RESTRICTED | Hash de senha usado na autenticação; nunca é senha em texto nem deve ser exposto. | Não aceita NULL. |
| permissions_json | TEXT | não | '[]' | — | INTERNAL | Fotografia serializada das permissões autorizadas para o uso offline. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| synced_at | TEXT | não | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Não aceita NULL. |
| last_login_at | TEXT | sim | — | — | PERSONAL | Instante do último login reconhecido. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| active | INTEGER | não | 1 | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| mobile_enabled | INTEGER | não | 1 | — | INTERNAL | Habilita o usuário para autenticação e uso no Mobile. | Não aceita NULL. |
| credential_version | TEXT | sim | — | — | RESTRICTED | Versão da credencial usada para invalidar autorizações antigas. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| credential_algorithm | TEXT | sim | — | — | RESTRICTED | Algoritmo do verificador de credenciais offline. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| credential_parameters | TEXT | sim | — | — | RESTRICTED | Parâmetros de derivação do verificador de credenciais offline. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| credential_salt | TEXT | sim | — | — | RESTRICTED | Salt do verificador de credenciais offline; não é senha. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| credential_verifier | TEXT | sim | — | — | RESTRICTED | Verificador derivado usado na autenticação offline; material de autenticação restrito. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| credential_updated_at | TEXT | sim | — | — | RESTRICTED | Instante da última alteração da credencial. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| deleted_at | TEXT | sim | — | — | INTERNAL | Instante da exclusão lógica; ausente enquanto o registro não foi excluído. | A ação indicada por este campo ainda não ocorreu ou não foi registrada. |

### DDL de auth_users

```sql
CREATE TABLE auth_users (
        id INTEGER PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        email TEXT,
        login TEXT NOT NULL,
        login_normalized TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        permissions_json TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL,
        synced_at TEXT NOT NULL,
        last_login_at TEXT
      , active INTEGER NOT NULL DEFAULT 1, mobile_enabled INTEGER NOT NULL DEFAULT 1, credential_version TEXT, credential_algorithm TEXT, credential_parameters TEXT, credential_salt TEXT, credential_verifier TEXT, credential_updated_at TEXT, deleted_at TEXT)
```

### Chaves, restrições e índices de auth_users

- **idx_auth_users_email**: `CREATE INDEX idx_auth_users_email<br>        ON auth_users (email)`
- **idx_auth_users_login_normalized**: `CREATE UNIQUE INDEX idx_auth_users_login_normalized<br>        ON auth_users (login_normalized)`
- **idx_auth_users_offline_login**: `CREATE INDEX idx_auth_users_offline_login<br>        ON auth_users (login_normalized, active, mobile_enabled, deleted_at)`
- **idx_auth_users_synced_at**: `CREATE INDEX idx_auth_users_synced_at<br>        ON auth_users (synced_at)`

## main.balance_entries

Contagens locais por balanço/produto, com evento estável para envio e conciliação.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| local_id | INTEGER | não | — | sim | INTERNAL | Identificador sequencial exclusivo do banco local; não substitui o event_id estável no servidor. | Não aceita NULL. |
| event_id | TEXT | não | — | — | INTERNAL | Identificador estável do evento lógico, reutilizado em retries para evitar duplicação. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| balance_id | INTEGER | não | — | — | INTERNAL | Balanço do ERP ao qual pertence a contagem local. | Não aceita NULL. |
| balance_description | TEXT | não | — | — | INTERNAL | Descrição do balanço observada no lançamento. | Não aceita NULL. |
| stock_label | TEXT | não | — | — | INTERNAL | Identificação do estoque/local contado no balanço. | Não aceita NULL. |
| product_id | INTEGER | não | — | — | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| barcode | TEXT | sim | — | — | INTERNAL | Código de barras do produto, preservado como texto quando o contrato permite zeros à esquerda. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| product_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição do produto no momento do lançamento. | Não aceita NULL. |
| movement_type | TEXT | não | — | — | INTERNAL | Natureza do lançamento local: inclusão ou remoção/estorno conforme rotina. | Não aceita NULL. |
| quantity_input | REAL | não | — | — | INTERNAL | Quantidade digitada pelo operador antes da conversão por embalagem. | Não aceita NULL. |
| package_count | REAL | não | — | — | INTERNAL | Número de embalagens informado no lançamento. | Não aceita NULL. |
| total_quantity | REAL | não | — | — | INTERNAL | Quantidade total calculada na unidade operacional do produto, após conversão de embalagem. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de balance_entries

```sql
CREATE TABLE balance_entries (
          local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          event_id TEXT NOT NULL UNIQUE,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          balance_id INTEGER NOT NULL,
          balance_description TEXT NOT NULL,
          stock_label TEXT NOT NULL,
          product_id INTEGER NOT NULL,
          barcode TEXT,
          product_description TEXT NOT NULL,
          movement_type TEXT NOT NULL CHECK (movement_type IN ('add', 'remove')),
          quantity_input REAL NOT NULL,
          package_count REAL NOT NULL,
          total_quantity REAL NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        )
```

### Relações de balance_entries

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de balance_entries

- **idx_balance_entries_balance_barcode**: `CREATE INDEX idx_balance_entries_balance_barcode<br>          ON balance_entries (user_id, store_id, balance_id, barcode)`
- **idx_balance_entries_balance_product**: `CREATE INDEX idx_balance_entries_balance_product<br>          ON balance_entries (user_id, store_id, balance_id, product_id, created_at DESC)`
- **idx_balance_entries_store_balance_created**: `CREATE INDEX idx_balance_entries_store_balance_created<br>          ON balance_entries (user_id, store_id, balance_id, created_at DESC, local_id DESC)`
- **sqlite_autoindex_balance_entries_1**: `Índice automático da chave declarada no DDL.`

## main.balance_headers

Balanços disponíveis na loja e identificação do estoque contado.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| store_id | INTEGER | não | — | sim | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| description | TEXT | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| stock_label | TEXT | não | — | — | INTERNAL | Identificação do estoque/local contado no balanço. | Não aceita NULL. |
| status_code | INTEGER | não | — | — | INTERNAL | Código de estado do balanço na origem ERP. | Não aceita NULL. |
| synced_at | TEXT | não | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de balance_headers

```sql
CREATE TABLE balance_headers (
          id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          description TEXT NOT NULL,
          stock_label TEXT NOT NULL,
          status_code INTEGER NOT NULL,
          synced_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (id, store_id)
        )
```

### Chaves, restrições e índices de balance_headers

- **idx_balance_headers_store_status**: `CREATE INDEX idx_balance_headers_store_status<br>          ON balance_headers (store_id, status_code, description)`
- **sqlite_autoindex_balance_headers_1**: `Índice automático da chave declarada no DDL.`

## main.breakage_entries

Lançamentos locais de quebra ou remoção, com data do movimento e observação; envio pela outbox.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| local_id | INTEGER | não | — | sim | INTERNAL | Identificador sequencial exclusivo do banco local; não substitui o event_id estável no servidor. | Não aceita NULL. |
| event_id | TEXT | não | — | — | INTERNAL | Identificador estável do evento lógico, reutilizado em retries para evitar duplicação. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| reason_id | INTEGER | não | — | — | INTERNAL | Motivo do movimento no cadastro sincronizado do ERP. | Não aceita NULL. |
| reason_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição do motivo no momento do lançamento. | Não aceita NULL. |
| product_id | INTEGER | não | — | — | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| barcode | TEXT | sim | — | — | INTERNAL | Código de barras do produto, preservado como texto quando o contrato permite zeros à esquerda. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| product_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição do produto no momento do lançamento. | Não aceita NULL. |
| movement_date | TEXT | não | — | — | INTERNAL | Data operacional escolhida para o movimento, independente da criação local. | Não aceita NULL. |
| observation | TEXT | não | — | — | INTERNAL | Observação livre associada ao lançamento operacional. | Não aceita NULL. |
| movement_type | TEXT | não | — | — | INTERNAL | Natureza do lançamento local: inclusão ou remoção/estorno conforme rotina. | Não aceita NULL. |
| quantity_input | REAL | não | — | — | INTERNAL | Quantidade digitada pelo operador antes da conversão por embalagem. | Não aceita NULL. |
| package_count | INTEGER | não | — | — | INTERNAL | Número de embalagens informado no lançamento. | Não aceita NULL. |
| total_quantity | REAL | não | — | — | INTERNAL | Quantidade total calculada na unidade operacional do produto, após conversão de embalagem. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de breakage_entries

```sql
CREATE TABLE breakage_entries (
        local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        event_id TEXT NOT NULL UNIQUE,
        user_id INTEGER NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
        store_id INTEGER NOT NULL,
        reason_id INTEGER NOT NULL,
        reason_description TEXT NOT NULL,
        product_id INTEGER NOT NULL,
        barcode TEXT,
        product_description TEXT NOT NULL,
        movement_date TEXT NOT NULL,
        observation TEXT NOT NULL,
        movement_type TEXT NOT NULL CHECK (movement_type IN ('add', 'remove')),
        quantity_input REAL NOT NULL CHECK (quantity_input > 0),
        package_count INTEGER NOT NULL CHECK (package_count > 0),
        total_quantity REAL NOT NULL CHECK (total_quantity > 0),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
```

### Relações de breakage_entries

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de breakage_entries

- **idx_breakage_entries_key**: `CREATE INDEX idx_breakage_entries_key<br>        ON breakage_entries (user_id, store_id, product_id, reason_id, movement_date, local_id DESC)`
- **idx_breakage_entries_list**: `CREATE INDEX idx_breakage_entries_list ON breakage_entries (user_id, store_id, created_at DESC)`
- **sqlite_autoindex_breakage_entries_1**: `Índice automático da chave declarada no DDL.`

## main.breakage_entry_dependencies

Dependência entre evento de remoção e inclusão de quebra, para preservar a ordem no reenvio.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| removal_event_id | TEXT | não | — | sim | INTERNAL | Evento de remoção que depende da inclusão original. | Não aceita NULL. |
| addition_event_id | TEXT | não | — | sim | INTERNAL | Evento de inclusão que deve ser processado antes da remoção. | Não aceita NULL. |

### DDL de breakage_entry_dependencies

```sql
CREATE TABLE breakage_entry_dependencies (
        removal_event_id TEXT NOT NULL REFERENCES breakage_entries(event_id) ON DELETE CASCADE,
        addition_event_id TEXT NOT NULL REFERENCES breakage_entries(event_id) ON DELETE CASCADE,
        PRIMARY KEY (removal_event_id, addition_event_id)
      )
```

### Relações de breakage_entry_dependencies

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "breakage_entries",
    "from": "addition_event_id",
    "to": "event_id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  },
  {
    "id": 1,
    "seq": 0,
    "table": "breakage_entries",
    "from": "removal_event_id",
    "to": "event_id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de breakage_entry_dependencies

- **idx_breakage_dependencies_addition**: `CREATE INDEX idx_breakage_dependencies_addition ON breakage_entry_dependencies (addition_event_id)`
- **sqlite_autoindex_breakage_entry_dependencies_1**: `Índice automático da chave declarada no DDL.`

## main.breakage_reasons

Motivos de quebra sincronizados do ERP.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| description | TEXT | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| active_status | INTEGER | não | — | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| synced_at | TEXT | não | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de breakage_reasons

```sql
CREATE TABLE breakage_reasons (
        id INTEGER PRIMARY KEY NOT NULL,
        description TEXT NOT NULL,
        active_status INTEGER NOT NULL CHECK (active_status IN (0, 1)),
        synced_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
```

## main.catalog_product_barcodes

Códigos de barras alternativos de um produto por loja.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| store_id | INTEGER | não | — | sim | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| product_id | INTEGER | não | — | sim | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| barcode | TEXT | não | — | sim | INTERNAL | Código de barras do produto, preservado como texto quando o contrato permite zeros à esquerda. | Não aceita NULL. |

### DDL de catalog_product_barcodes

```sql
CREATE TABLE catalog_product_barcodes (
        store_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        barcode TEXT NOT NULL,
        PRIMARY KEY (store_id, product_id, barcode),
        FOREIGN KEY (store_id, product_id)
          REFERENCES catalog_products (store_id, id)
          ON DELETE CASCADE
      )
```

### Relações de catalog_product_barcodes

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "catalog_products",
    "from": "store_id",
    "to": "store_id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  },
  {
    "id": 0,
    "seq": 1,
    "table": "catalog_products",
    "from": "product_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de catalog_product_barcodes

- **idx_catalog_product_barcodes_lookup**: `CREATE INDEX idx_catalog_product_barcodes_lookup<br>        ON catalog_product_barcodes (store_id, barcode, product_id)`
- **sqlite_autoindex_catalog_product_barcodes_1**: `Índice automático da chave declarada no DDL.`

## main.catalog_products

Catálogo operacional por loja: identificação, embalagem, estoque, custos e atributos para lançamento offline.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| store_id | INTEGER | não | — | sim | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| barcode | TEXT | sim | — | — | INTERNAL | Código de barras do produto, preservado como texto quando o contrato permite zeros à esquerda. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| description | TEXT | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| package_quantity | REAL | sim | — | — | INTERNAL | Quantidade de unidades por embalagem conforme catálogo/lançamento. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| packaging_type_id | INTEGER | sim | — | — | INTERNAL | Código do tipo de embalagem do produto na origem. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| packaging_description | TEXT | sim | — | — | INTERNAL | Descrição da embalagem usada no lançamento. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| shelf_code | TEXT | sim | — | — | INTERNAL | Identificação da gôndola usada no catálogo ou lançamento de ruptura. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| active_status | INTEGER | não | 1 | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| synced_at | TEXT | não | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| decimal_allowed | INTEGER | não | 0 | — | INTERNAL | Indica se o produto aceita lançamento com fração de unidade. | Não aceita NULL. |
| sale_price | REAL | sim | — | — | INTERNAL | Preço de venda retornado pelo catálogo da loja, em moeda da operação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| stock_quantity | REAL | sim | — | — | INTERNAL | Saldo de estoque informado pela origem na última sincronização. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| exchange_quantity | REAL | sim | — | — | INTERNAL | Saldo/quantidade de troca informada pela origem na última sincronização. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| average_cost_with_tax | REAL | sim | — | — | INTERNAL | Custo médio com impostos informado pela origem, em moeda da operação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| gross_weight | REAL | sim | — | — | INTERNAL | Peso bruto do produto conforme unidade informada pelo catálogo ERP. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| quantity_scale | INTEGER | não | 0 | — | INTERNAL | Escala de casas decimais permitida para quantidades do produto. | Não aceita NULL. |
| temperature | REAL | sim | — | — | INTERNAL | Temperatura informada para o produto ou na conferência; respeitar unidade e validação do fluxo. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |

### DDL de catalog_products

```sql
CREATE TABLE catalog_products (
        id INTEGER NOT NULL,
        store_id INTEGER NOT NULL,
        barcode TEXT,
        description TEXT NOT NULL,
        package_quantity REAL,
        packaging_type_id INTEGER,
        packaging_description TEXT,
        shelf_code TEXT,
        active_status INTEGER NOT NULL DEFAULT 1,
        synced_at TEXT NOT NULL,
        updated_at TEXT NOT NULL, decimal_allowed INTEGER NOT NULL DEFAULT 0, sale_price REAL, stock_quantity REAL, exchange_quantity REAL, average_cost_with_tax REAL, gross_weight REAL, quantity_scale INTEGER NOT NULL DEFAULT 0, temperature REAL,
        PRIMARY KEY (store_id, id)
      )
```

### Chaves, restrições e índices de catalog_products

- **idx_catalog_products_barcode**: `CREATE INDEX idx_catalog_products_barcode<br>        ON catalog_products (store_id, barcode)`
- **idx_catalog_products_lookup**: `CREATE INDEX idx_catalog_products_lookup<br>        ON catalog_products (store_id, description, id)`
- **idx_catalog_products_shelf**: `CREATE INDEX idx_catalog_products_shelf<br>        ON catalog_products (store_id, shelf_code)`
- **sqlite_autoindex_catalog_products_1**: `Índice automático da chave declarada no DDL.`

## main.consumption_entries

Lançamentos locais de consumo e estorno com produto, motivo e quantidade; envio pela outbox.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| local_id | INTEGER | não | — | sim | INTERNAL | Identificador sequencial exclusivo do banco local; não substitui o event_id estável no servidor. | Não aceita NULL. |
| event_id | TEXT | não | — | — | INTERNAL | Identificador estável do evento lógico, reutilizado em retries para evitar duplicação. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| reason_id | INTEGER | não | — | — | INTERNAL | Motivo do movimento no cadastro sincronizado do ERP. | Não aceita NULL. |
| reason_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição do motivo no momento do lançamento. | Não aceita NULL. |
| product_id | INTEGER | não | — | — | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| barcode | TEXT | sim | — | — | INTERNAL | Código de barras do produto, preservado como texto quando o contrato permite zeros à esquerda. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| product_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição do produto no momento do lançamento. | Não aceita NULL. |
| movement_type | TEXT | não | — | — | INTERNAL | Natureza do lançamento local: inclusão ou remoção/estorno conforme rotina. | Não aceita NULL. |
| quantity_input | REAL | não | — | — | INTERNAL | Quantidade digitada pelo operador antes da conversão por embalagem. | Não aceita NULL. |
| package_count | REAL | não | — | — | INTERNAL | Número de embalagens informado no lançamento. | Não aceita NULL. |
| total_quantity | REAL | não | — | — | INTERNAL | Quantidade total calculada na unidade operacional do produto, após conversão de embalagem. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de consumption_entries

```sql
CREATE TABLE consumption_entries (
          local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          event_id TEXT NOT NULL UNIQUE,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          reason_id INTEGER NOT NULL,
          reason_description TEXT NOT NULL,
          product_id INTEGER NOT NULL,
          barcode TEXT,
          product_description TEXT NOT NULL,
          movement_type TEXT NOT NULL CHECK (movement_type IN ('add', 'remove')),
          quantity_input REAL NOT NULL,
          package_count REAL NOT NULL,
          total_quantity REAL NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        )
```

### Relações de consumption_entries

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de consumption_entries

- **idx_consumption_entries_reason_product**: `CREATE INDEX idx_consumption_entries_reason_product<br>          ON consumption_entries (user_id, store_id, reason_id, product_id, created_at DESC)`
- **idx_consumption_entries_store_created**: `CREATE INDEX idx_consumption_entries_store_created<br>          ON consumption_entries (user_id, store_id, created_at DESC)`
- **sqlite_autoindex_consumption_entries_1**: `Índice automático da chave declarada no DDL.`

## main.consumption_reasons

Motivos de consumo sincronizados do ERP.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| description | TEXT | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| active_status | INTEGER | não | 1 | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| synced_at | TEXT | não | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de consumption_reasons

```sql
CREATE TABLE consumption_reasons (
          id INTEGER PRIMARY KEY NOT NULL,
          description TEXT NOT NULL,
          active_status INTEGER NOT NULL DEFAULT 1,
          synced_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
```

### Chaves, restrições e índices de consumption_reasons

- **idx_consumption_reasons_active**: `CREATE INDEX idx_consumption_reasons_active<br>          ON consumption_reasons (active_status, description)`

## main.device_auth_state

Estado singleton da instalação provisionada, revisão de autorização e cursor do bootstrap.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| device_id | TEXT | sim | — | — | INTERNAL | Dispositivo relacionado; a representação depende do contrato e da chave da tabela de destino. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| installation_id | TEXT | não | — | — | INTERNAL | Identidade estável da instalação do aplicativo, independente da sessão do operador. | Não aceita NULL. |
| status | TEXT | não | — | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| provisioned_at | TEXT | sim | — | — | INTERNAL | Instante do provisionamento autorizado da instalação. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| authorization_revision | INTEGER | não | 0 | — | INTERNAL | Revisão da autorização usada para reconciliar escopos e eventos offline. | Não aceita NULL. |
| last_bootstrap_cursor | TEXT | sim | — | — | INTERNAL | Cursor opaco do último bootstrap aplicado no dispositivo. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| last_sync_at | TEXT | sim | — | — | INTERNAL | Instante da última sincronização registrada. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| last_operator_user_id | INTEGER | sim | — | — | INTERNAL | Último operador associado ao estado do dispositivo. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de device_auth_state

```sql
CREATE TABLE device_auth_state (
        id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
        device_id TEXT,
        installation_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK (
          status IN ('NOT_PROVISIONED', 'ACTIVE', 'REAUTH_REQUIRED', 'REVOKED')
        ),
        provisioned_at TEXT,
        authorization_revision INTEGER NOT NULL DEFAULT 0,
        last_bootstrap_cursor TEXT,
        last_sync_at TEXT,
        last_operator_user_id INTEGER,
        updated_at TEXT NOT NULL
      )
```

## main.exchange_entries

Lançamentos locais de troca com quantidade de entrada, embalagens e total calculado; envio pela outbox.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| local_id | INTEGER | não | — | sim | INTERNAL | Identificador sequencial exclusivo do banco local; não substitui o event_id estável no servidor. | Não aceita NULL. |
| event_id | TEXT | não | — | — | INTERNAL | Identificador estável do evento lógico, reutilizado em retries para evitar duplicação. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| reason_id | INTEGER | não | — | — | INTERNAL | Motivo do movimento no cadastro sincronizado do ERP. | Não aceita NULL. |
| reason_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição do motivo no momento do lançamento. | Não aceita NULL. |
| product_id | INTEGER | não | — | — | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| barcode | TEXT | sim | — | — | INTERNAL | Código de barras do produto, preservado como texto quando o contrato permite zeros à esquerda. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| product_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição do produto no momento do lançamento. | Não aceita NULL. |
| movement_type | TEXT | não | — | — | INTERNAL | Natureza do lançamento local: inclusão ou remoção/estorno conforme rotina. | Não aceita NULL. |
| quantity_input | REAL | não | — | — | INTERNAL | Quantidade digitada pelo operador antes da conversão por embalagem. | Não aceita NULL. |
| package_count | REAL | não | — | — | INTERNAL | Número de embalagens informado no lançamento. | Não aceita NULL. |
| total_quantity | REAL | não | — | — | INTERNAL | Quantidade total calculada na unidade operacional do produto, após conversão de embalagem. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de exchange_entries

```sql
CREATE TABLE exchange_entries (
          local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          event_id TEXT NOT NULL UNIQUE,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          reason_id INTEGER NOT NULL,
          reason_description TEXT NOT NULL,
          product_id INTEGER NOT NULL,
          barcode TEXT,
          product_description TEXT NOT NULL,
          movement_type TEXT NOT NULL CHECK (movement_type IN ('add', 'remove')),
          quantity_input REAL NOT NULL,
          package_count REAL NOT NULL,
          total_quantity REAL NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        )
```

### Relações de exchange_entries

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de exchange_entries

- **idx_exchange_entries_reason_product**: `CREATE INDEX idx_exchange_entries_reason_product<br>          ON exchange_entries (user_id, store_id, reason_id, product_id, created_at DESC)`
- **idx_exchange_entries_store_created**: `CREATE INDEX idx_exchange_entries_store_created<br>          ON exchange_entries (user_id, store_id, created_at DESC)`
- **sqlite_autoindex_exchange_entries_1**: `Índice automático da chave declarada no DDL.`

## main.exchange_reasons

Motivos de troca sincronizados do ERP.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| description | TEXT | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| active_status | INTEGER | não | 1 | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| synced_at | TEXT | não | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de exchange_reasons

```sql
CREATE TABLE exchange_reasons (
          id INTEGER PRIMARY KEY NOT NULL,
          description TEXT NOT NULL,
          active_status INTEGER NOT NULL DEFAULT 1,
          synced_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
```

### Chaves, restrições e índices de exchange_reasons

- **idx_exchange_reasons_active**: `CREATE INDEX idx_exchange_reasons_active<br>          ON exchange_reasons (active_status, description)`

## main.home_favorites

Atalhos favoritos do usuário e sua ordenação na tela inicial.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| route_key | TEXT | não | — | — | INTERNAL | Chave da rota favoritada pelo usuário. | Não aceita NULL. |
| label | TEXT | não | — | — | INTERNAL | Rótulo amigável usado na interface. | Não aceita NULL. |
| icon | TEXT | não | — | — | INTERNAL | Nome do ícone associado ao favorito. | Não aceita NULL. |
| sort_order | INTEGER | não | — | — | INTERNAL | Ordem de apresentação ou processamento dentro do agrupamento pai. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de home_favorites

```sql
CREATE TABLE home_favorites (
        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        user_id INTEGER NOT NULL,
        route_key TEXT NOT NULL,
        label TEXT NOT NULL,
        icon TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE,
        UNIQUE (user_id, route_key)
      )
```

### Relações de home_favorites

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de home_favorites

- **idx_home_favorites_user_sort**: `CREATE INDEX idx_home_favorites_user_sort<br>        ON home_favorites (user_id, sort_order, id)`
- **sqlite_autoindex_home_favorites_1**: `Índice automático da chave declarada no DDL.`

## main.incoming_invoice_conferences

Conferência local de nota de entrada, senha, quantidade de pallets e ciclo de transmissão.

Responsável: **PDT Mobile** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | TEXT | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| invoice_password | TEXT | não | — | — | RESTRICTED | Senha de identificação da nota na operação de conferência; não é a senha de login do usuário. | Não aceita NULL. |
| local_status | TEXT | não | 'draft' | — | INTERNAL | Estado local da conferência, independente da confirmação remota. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| pallet_quantity | INTEGER | sim | — | — | INTERNAL | Quantidade de pallets registrada na conferência de entrada. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| current_event_id | TEXT | sim | — | — | INTERNAL | Evento que representa o ciclo corrente de transmissão da conferência. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| transmission_status | TEXT | não | 'pending' | — | INTERNAL | Estado da transmissão da conferência, reconciliado com a outbox. | Não aceita NULL. |

### DDL de incoming_invoice_conferences

```sql
CREATE TABLE incoming_invoice_conferences (
          id TEXT PRIMARY KEY NOT NULL,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          invoice_password TEXT NOT NULL
            CHECK (
              length(invoice_password) > 0
              AND invoice_password NOT GLOB '*[^0-9]*'
            ),
          local_status TEXT NOT NULL DEFAULT 'draft'
            CHECK (local_status IN ('draft')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL, pallet_quantity INTEGER
          CHECK (
            pallet_quantity IS NULL
            OR (
              typeof(pallet_quantity) = 'integer'
              AND pallet_quantity >= 0
            )
          ), current_event_id TEXT, transmission_status TEXT NOT NULL DEFAULT 'pending'
          CHECK (transmission_status IN ('pending', 'sending', 'sent', 'failed')),
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        )
```

### Relações de incoming_invoice_conferences

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de incoming_invoice_conferences

- **idx_incoming_invoice_conferences_store_created**: `CREATE INDEX idx_incoming_invoice_conferences_store_created<br>          ON incoming_invoice_conferences (user_id, store_id, created_at DESC)`
- **sqlite_autoindex_incoming_invoice_conferences_1**: `Índice automático da chave declarada no DDL.`
- **trg_incoming_invoice_conferences_context_update**: `CREATE TRIGGER trg_incoming_invoice_conferences_context_update<br>      BEFORE UPDATE OF user_id, store_id ON incoming_invoice_conferences<br>      FOR EACH ROW<br>      WHEN EXISTS (<br>        SELECT 1<br>        FROM incoming_invoice_items AS item<br>        WHERE item.conference_id = NEW.id<br>          AND (<br>            item.user_id <> NEW.user_id<br>            OR item.store_id <> NEW.store_id<br>          )<br>      )<br>      BEGIN<br>        SELECT RAISE(ABORT, 'incoming invoice conference context mismatch');<br>      END`

## main.incoming_invoice_item_validities

Validades e quantidades por item de conferência de entrada, preservando vínculo ao usuário/loja.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| local_id | INTEGER | não | — | sim | INTERNAL | Identificador sequencial exclusivo do banco local; não substitui o event_id estável no servidor. | Não aceita NULL. |
| id | TEXT | não | — | — | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| conference_id | TEXT | não | — | — | INTERNAL | Conferência à qual pertence o item ou validade. | Não aceita NULL. |
| item_id | TEXT | não | — | — | INTERNAL | Item da conferência ao qual pertence a validade. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| expiration_date | TEXT | não | — | — | INTERNAL | Data de validade informada para o lote/quantidade do item. | Não aceita NULL. |
| quantity | REAL | não | — | — | INTERNAL | Quantidade registrada no contexto do item ou validade. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de incoming_invoice_item_validities

```sql
CREATE TABLE incoming_invoice_item_validities (
          local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          id TEXT NOT NULL UNIQUE,
          conference_id TEXT NOT NULL,
          item_id TEXT NOT NULL,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          expiration_date TEXT NOT NULL,
          quantity REAL NOT NULL CHECK (quantity >= 0),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (conference_id)
            REFERENCES incoming_invoice_conferences (id) ON DELETE CASCADE,
          FOREIGN KEY (item_id)
            REFERENCES incoming_invoice_items (id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        )
```

### Relações de incoming_invoice_item_validities

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  },
  {
    "id": 1,
    "seq": 0,
    "table": "incoming_invoice_items",
    "from": "item_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  },
  {
    "id": 2,
    "seq": 0,
    "table": "incoming_invoice_conferences",
    "from": "conference_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de incoming_invoice_item_validities

- **idx_incoming_invoice_item_validities_conference**: `CREATE INDEX idx_incoming_invoice_item_validities_conference<br>          ON incoming_invoice_item_validities (<br>            user_id, store_id, conference_id, item_id, expiration_date<br>          )`
- **sqlite_autoindex_incoming_invoice_item_validities_1**: `Índice automático da chave declarada no DDL.`
- **trg_incoming_invoice_validities_context_insert**: `CREATE TRIGGER trg_incoming_invoice_validities_context_insert<br>      BEFORE INSERT ON incoming_invoice_item_validities<br>      FOR EACH ROW<br>      WHEN NOT EXISTS (<br>        SELECT 1<br>        FROM incoming_invoice_items AS item<br>        INNER JOIN incoming_invoice_conferences AS conference<br>          ON conference.id = item.conference_id<br>          AND conference.user_id = item.user_id<br>          AND conference.store_id = item.store_id<br>        WHERE item.id = NEW.item_id<br>          AND item.conference_id = NEW.conference_id<br>          AND item.user_id = NEW.user_id<br>          AND item.store_id = NEW.store_id<br>      )<br>      BEGIN<br>        SELECT RAISE(ABORT, 'incoming invoice validity context mismatch');<br>      END`
- **trg_incoming_invoice_validities_context_update**: `CREATE TRIGGER trg_incoming_invoice_validities_context_update<br>      BEFORE UPDATE OF conference_id, item_id, user_id, store_id<br>      ON incoming_invoice_item_validities<br>      FOR EACH ROW<br>      WHEN NOT EXISTS (<br>        SELECT 1<br>        FROM incoming_invoice_items AS item<br>        INNER JOIN incoming_invoice_conferences AS conference<br>          ON conference.id = item.conference_id<br>          AND conference.user_id = item.user_id<br>          AND conference.store_id = item.store_id<br>        WHERE item.id = NEW.item_id<br>          AND item.conference_id = NEW.conference_id<br>          AND item.user_id = NEW.user_id<br>          AND item.store_id = NEW.store_id<br>      )<br>      BEGIN<br>        SELECT RAISE(ABORT, 'incoming invoice validity context mismatch');<br>      END`
- **trg_incoming_invoice_validities_quantity_insert**: `CREATE TRIGGER trg_incoming_invoice_validities_quantity_insert<br>      BEFORE INSERT ON incoming_invoice_item_validities<br>      FOR EACH ROW<br>      WHEN NEW.quantity <= 0<br>      BEGIN<br>        SELECT RAISE(ABORT, 'incoming invoice validity quantity must be positive');<br>      END`
- **trg_incoming_invoice_validities_quantity_update**: `CREATE TRIGGER trg_incoming_invoice_validities_quantity_update<br>      BEFORE UPDATE OF quantity ON incoming_invoice_item_validities<br>      FOR EACH ROW<br>      WHEN NEW.quantity <= 0<br>      BEGIN<br>        SELECT RAISE(ABORT, 'incoming invoice validity quantity must be positive');<br>      END`

## main.incoming_invoice_items

Produtos da conferência de entrada, quantidades, pesos, temperatura e evento de transmissão.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| local_id | INTEGER | não | — | sim | INTERNAL | Identificador sequencial exclusivo do banco local; não substitui o event_id estável no servidor. | Não aceita NULL. |
| id | TEXT | não | — | — | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| conference_id | TEXT | não | — | — | INTERNAL | Conferência à qual pertence o item ou validade. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| product_id | INTEGER | não | — | — | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| barcode | TEXT | sim | — | — | INTERNAL | Código de barras do produto, preservado como texto quando o contrato permite zeros à esquerda. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| product_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição do produto no momento do lançamento. | Não aceita NULL. |
| quantity | REAL | não | — | — | INTERNAL | Quantidade registrada no contexto do item ou validade. | Não aceita NULL. |
| package_quantity | REAL | não | — | — | INTERNAL | Quantidade de unidades por embalagem conforme catálogo/lançamento. | Não aceita NULL. |
| total_quantity | REAL | não | — | — | INTERNAL | Quantidade total calculada na unidade operacional do produto, após conversão de embalagem. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| packaging_description | TEXT | sim | — | — | INTERNAL | Descrição da embalagem usada no lançamento. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| movement_type | TEXT | não | 'add' | — | INTERNAL | Natureza do lançamento local: inclusão ou remoção/estorno conforme rotina. | Não aceita NULL. |
| box_quantity | INTEGER | não | 0 | — | INTERNAL | Quantidade de caixas informada na conferência. | Não aceita NULL. |
| box_weight | REAL | não | 0 | — | INTERNAL | Peso informado para as caixas no fluxo de conferência. | Não aceita NULL. |
| stock_quantity | REAL | sim | — | — | INTERNAL | Saldo de estoque informado pela origem na última sincronização. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| sale_price | REAL | sim | — | — | INTERNAL | Preço de venda retornado pelo catálogo da loja, em moeda da operação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| average_cost_with_tax | REAL | sim | — | — | INTERNAL | Custo médio com impostos informado pela origem, em moeda da operação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| temperature | REAL | sim | — | — | INTERNAL | Temperatura informada para o produto ou na conferência; respeitar unidade e validação do fluxo. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| transmission_event_id | TEXT | sim | — | — | INTERNAL | Evento da outbox que representa a transmissão do item. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |

### DDL de incoming_invoice_items

```sql
CREATE TABLE incoming_invoice_items (
          local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          id TEXT NOT NULL UNIQUE,
          conference_id TEXT NOT NULL,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          product_id INTEGER NOT NULL,
          barcode TEXT,
          product_description TEXT NOT NULL,
          quantity REAL NOT NULL CHECK (quantity >= 0),
          package_quantity REAL NOT NULL CHECK (package_quantity > 0),
          total_quantity REAL NOT NULL CHECK (total_quantity >= 0),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL, packaging_description TEXT, movement_type TEXT NOT NULL DEFAULT 'add' CHECK (movement_type IN ('add', 'remove')), box_quantity INTEGER NOT NULL DEFAULT 0 CHECK (typeof(box_quantity) = 'integer' AND box_quantity >= 0), box_weight REAL NOT NULL DEFAULT 0 CHECK (box_weight >= 0), stock_quantity REAL, sale_price REAL, average_cost_with_tax REAL, temperature REAL, transmission_event_id TEXT,
          FOREIGN KEY (conference_id)
            REFERENCES incoming_invoice_conferences (id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        )
```

### Relações de incoming_invoice_items

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  },
  {
    "id": 1,
    "seq": 0,
    "table": "incoming_invoice_conferences",
    "from": "conference_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de incoming_invoice_items

- **idx_incoming_invoice_items_conference_created**: `CREATE INDEX idx_incoming_invoice_items_conference_created<br>          ON incoming_invoice_items (conference_id, created_at DESC, local_id DESC)`
- **idx_incoming_invoice_items_product**: `CREATE INDEX idx_incoming_invoice_items_product<br>          ON incoming_invoice_items (user_id, store_id, conference_id, product_id)`
- **idx_incoming_invoice_items_transmission_event**: `CREATE INDEX idx_incoming_invoice_items_transmission_event<br>        ON incoming_invoice_items (conference_id, transmission_event_id)`
- **sqlite_autoindex_incoming_invoice_items_1**: `Índice automático da chave declarada no DDL.`
- **trg_incoming_invoice_items_context_insert**: `CREATE TRIGGER trg_incoming_invoice_items_context_insert<br>      BEFORE INSERT ON incoming_invoice_items<br>      FOR EACH ROW<br>      WHEN NOT EXISTS (<br>        SELECT 1<br>        FROM incoming_invoice_conferences AS conference<br>        WHERE conference.id = NEW.conference_id<br>          AND conference.user_id = NEW.user_id<br>          AND conference.store_id = NEW.store_id<br>      )<br>      BEGIN<br>        SELECT RAISE(ABORT, 'incoming invoice item context mismatch');<br>      END`
- **trg_incoming_invoice_items_context_update**: `CREATE TRIGGER trg_incoming_invoice_items_context_update<br>      BEFORE UPDATE OF conference_id, user_id, store_id ON incoming_invoice_items<br>      FOR EACH ROW<br>      WHEN NOT EXISTS (<br>        SELECT 1<br>        FROM incoming_invoice_conferences AS conference<br>        WHERE conference.id = NEW.conference_id<br>          AND conference.user_id = NEW.user_id<br>          AND conference.store_id = NEW.store_id<br>      )<br>      BEGIN<br>        SELECT RAISE(ABORT, 'incoming invoice item context mismatch');<br>      END`

## main.loss_entries

Lançamentos locais de perda ou remoção, com data do movimento e observação; envio pela outbox.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| local_id | INTEGER | não | — | sim | INTERNAL | Identificador sequencial exclusivo do banco local; não substitui o event_id estável no servidor. | Não aceita NULL. |
| event_id | TEXT | não | — | — | INTERNAL | Identificador estável do evento lógico, reutilizado em retries para evitar duplicação. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| reason_id | INTEGER | não | — | — | INTERNAL | Motivo do movimento no cadastro sincronizado do ERP. | Não aceita NULL. |
| reason_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição do motivo no momento do lançamento. | Não aceita NULL. |
| product_id | INTEGER | não | — | — | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| barcode | TEXT | sim | — | — | INTERNAL | Código de barras do produto, preservado como texto quando o contrato permite zeros à esquerda. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| product_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição do produto no momento do lançamento. | Não aceita NULL. |
| movement_date | TEXT | não | — | — | INTERNAL | Data operacional escolhida para o movimento, independente da criação local. | Não aceita NULL. |
| observation | TEXT | não | — | — | INTERNAL | Observação livre associada ao lançamento operacional. | Não aceita NULL. |
| movement_type | TEXT | não | — | — | INTERNAL | Natureza do lançamento local: inclusão ou remoção/estorno conforme rotina. | Não aceita NULL. |
| quantity_input | REAL | não | — | — | INTERNAL | Quantidade digitada pelo operador antes da conversão por embalagem. | Não aceita NULL. |
| package_count | INTEGER | não | — | — | INTERNAL | Número de embalagens informado no lançamento. | Não aceita NULL. |
| total_quantity | REAL | não | — | — | INTERNAL | Quantidade total calculada na unidade operacional do produto, após conversão de embalagem. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de loss_entries

```sql
CREATE TABLE loss_entries (
        local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        event_id TEXT NOT NULL UNIQUE,
        user_id INTEGER NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
        store_id INTEGER NOT NULL,
        reason_id INTEGER NOT NULL,
        reason_description TEXT NOT NULL,
        product_id INTEGER NOT NULL,
        barcode TEXT,
        product_description TEXT NOT NULL,
        movement_date TEXT NOT NULL,
        observation TEXT NOT NULL,
        movement_type TEXT NOT NULL CHECK (movement_type IN ('add', 'remove')),
        quantity_input REAL NOT NULL CHECK (quantity_input > 0),
        package_count INTEGER NOT NULL CHECK (package_count > 0),
        total_quantity REAL NOT NULL CHECK (total_quantity > 0),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
```

### Relações de loss_entries

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de loss_entries

- **idx_loss_entries_key**: `CREATE INDEX idx_loss_entries_key<br>        ON loss_entries (user_id, store_id, product_id, reason_id, movement_date, local_id DESC)`
- **idx_loss_entries_list**: `CREATE INDEX idx_loss_entries_list ON loss_entries (user_id, store_id, created_at DESC)`
- **sqlite_autoindex_loss_entries_1**: `Índice automático da chave declarada no DDL.`

## main.loss_entry_dependencies

Dependência entre evento de remoção e inclusão de perda, para preservar a ordem no reenvio.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| removal_event_id | TEXT | não | — | sim | INTERNAL | Evento de remoção que depende da inclusão original. | Não aceita NULL. |
| addition_event_id | TEXT | não | — | sim | INTERNAL | Evento de inclusão que deve ser processado antes da remoção. | Não aceita NULL. |

### DDL de loss_entry_dependencies

```sql
CREATE TABLE loss_entry_dependencies (
        removal_event_id TEXT NOT NULL REFERENCES loss_entries(event_id) ON DELETE CASCADE,
        addition_event_id TEXT NOT NULL REFERENCES loss_entries(event_id) ON DELETE CASCADE,
        PRIMARY KEY (removal_event_id, addition_event_id)
      )
```

### Relações de loss_entry_dependencies

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "loss_entries",
    "from": "addition_event_id",
    "to": "event_id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  },
  {
    "id": 1,
    "seq": 0,
    "table": "loss_entries",
    "from": "removal_event_id",
    "to": "event_id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de loss_entry_dependencies

- **idx_loss_dependencies_addition**: `CREATE INDEX idx_loss_dependencies_addition ON loss_entry_dependencies (addition_event_id)`
- **sqlite_autoindex_loss_entry_dependencies_1**: `Índice automático da chave declarada no DDL.`

## main.loss_reasons

Motivos de perda sincronizados do ERP.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| description | TEXT | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| active_status | INTEGER | não | — | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| synced_at | TEXT | não | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de loss_reasons

```sql
CREATE TABLE loss_reasons (
        id INTEGER PRIMARY KEY NOT NULL,
        description TEXT NOT NULL,
        active_status INTEGER NOT NULL CHECK (active_status IN (0, 1)),
        synced_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
```

## main.master_stores

Cache de lojas autorizadas e seus dados de identificação.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| description | TEXT | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| store_name | TEXT | não | — | — | INTERNAL | Nome comercial da loja usado na apresentação. | Não aceita NULL. |
| cnpj | TEXT | sim | — | — | INTERNAL | CNPJ de identificação da loja; preservar formatação conforme integração. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| active_status | INTEGER | não | 1 | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| synced_at | TEXT | não | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de master_stores

```sql
CREATE TABLE master_stores (
        id INTEGER PRIMARY KEY NOT NULL,
        description TEXT NOT NULL,
        store_name TEXT NOT NULL,
        cnpj TEXT,
        active_status INTEGER NOT NULL DEFAULT 1,
        synced_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
```

### Chaves, restrições e índices de master_stores

- **idx_master_stores_active**: `CREATE INDEX idx_master_stores_active<br>        ON master_stores (active_status, description)`

## main.offline_login_attempts

Controle local de falhas e bloqueio temporário por login normalizado.

Responsável: **PDT Mobile** · Classificação: **PERSONAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| normalized_username | TEXT | não | — | sim | PERSONAL | Login normalizado usado na comparação e no controle de bloqueios locais. | Não aceita NULL. |
| failed_attempts | INTEGER | não | 0 | — | INTERNAL | Contador de falhas consecutivas no login offline. | Não aceita NULL. |
| last_failed_at | TEXT | sim | — | — | INTERNAL | Instante da última tentativa de login recusada. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| blocked_until | TEXT | sim | — | — | INTERNAL | Fim do bloqueio temporário de login. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de offline_login_attempts

```sql
CREATE TABLE offline_login_attempts (
        normalized_username TEXT PRIMARY KEY NOT NULL,
        failed_attempts INTEGER NOT NULL DEFAULT 0,
        last_failed_at TEXT,
        blocked_until TEXT,
        updated_at TEXT NOT NULL
      )
```

### Chaves, restrições e índices de offline_login_attempts

- **sqlite_autoindex_offline_login_attempts_1**: `Índice automático da chave declarada no DDL.`

## main.outgoing_invoice_conferences

Conferência local de nota de saída, senha de identificação e estado do ciclo de transmissão.

Responsável: **PDT Mobile** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | TEXT | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| invoice_password | TEXT | não | — | — | RESTRICTED | Senha de identificação da nota na operação de conferência; não é a senha de login do usuário. | Não aceita NULL. |
| transmission_status | TEXT | não | 'pending' | — | INTERNAL | Estado da transmissão da conferência, reconciliado com a outbox. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| current_event_id | TEXT | sim | — | — | INTERNAL | Evento que representa o ciclo corrente de transmissão da conferência. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |

### DDL de outgoing_invoice_conferences

```sql
CREATE TABLE outgoing_invoice_conferences (
          id TEXT PRIMARY KEY NOT NULL,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          invoice_password TEXT NOT NULL
            CHECK (
              length(invoice_password) > 0
              AND invoice_password NOT GLOB '*[^0-9]*'
            ),
          transmission_status TEXT NOT NULL DEFAULT 'pending'
            CHECK (transmission_status IN ('pending', 'sending', 'sent', 'failed')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL, current_event_id TEXT,
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        )
```

### Relações de outgoing_invoice_conferences

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de outgoing_invoice_conferences

- **idx_outgoing_invoice_conferences_store_created**: `CREATE INDEX idx_outgoing_invoice_conferences_store_created<br>          ON outgoing_invoice_conferences (user_id, store_id, created_at DESC)`
- **sqlite_autoindex_outgoing_invoice_conferences_1**: `Índice automático da chave declarada no DDL.`

## main.outgoing_invoice_items

Produtos e quantidades conferidos na nota de saída, vinculados ao evento transmitido.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| local_id | INTEGER | não | — | sim | INTERNAL | Identificador sequencial exclusivo do banco local; não substitui o event_id estável no servidor. | Não aceita NULL. |
| id | TEXT | não | — | — | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| conference_id | TEXT | não | — | — | INTERNAL | Conferência à qual pertence o item ou validade. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| product_id | INTEGER | não | — | — | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| barcode | TEXT | sim | — | — | INTERNAL | Código de barras do produto, preservado como texto quando o contrato permite zeros à esquerda. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| product_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição do produto no momento do lançamento. | Não aceita NULL. |
| packaging_description | TEXT | sim | — | — | INTERNAL | Descrição da embalagem usada no lançamento. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| movement_type | TEXT | não | — | — | INTERNAL | Natureza do lançamento local: inclusão ou remoção/estorno conforme rotina. | Não aceita NULL. |
| quantity_input | REAL | não | — | — | INTERNAL | Quantidade digitada pelo operador antes da conversão por embalagem. | Não aceita NULL. |
| package_count | REAL | não | — | — | INTERNAL | Número de embalagens informado no lançamento. | Não aceita NULL. |
| total_quantity | REAL | não | — | — | INTERNAL | Quantidade total calculada na unidade operacional do produto, após conversão de embalagem. | Não aceita NULL. |
| box_quantity | INTEGER | não | 0 | — | INTERNAL | Quantidade de caixas informada na conferência. | Não aceita NULL. |
| box_weight | REAL | não | 0 | — | INTERNAL | Peso informado para as caixas no fluxo de conferência. | Não aceita NULL. |
| stock_quantity | REAL | sim | — | — | INTERNAL | Saldo de estoque informado pela origem na última sincronização. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| sale_price | REAL | sim | — | — | INTERNAL | Preço de venda retornado pelo catálogo da loja, em moeda da operação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| average_cost_with_tax | REAL | sim | — | — | INTERNAL | Custo médio com impostos informado pela origem, em moeda da operação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| transmission_event_id | TEXT | sim | — | — | INTERNAL | Evento da outbox que representa a transmissão do item. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |

### DDL de outgoing_invoice_items

```sql
CREATE TABLE outgoing_invoice_items (
          local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          id TEXT NOT NULL UNIQUE,
          conference_id TEXT NOT NULL,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          product_id INTEGER NOT NULL,
          barcode TEXT,
          product_description TEXT NOT NULL,
          packaging_description TEXT,
          movement_type TEXT NOT NULL CHECK (movement_type IN ('add', 'remove')),
          quantity_input REAL NOT NULL CHECK (quantity_input > 0),
          package_count REAL NOT NULL CHECK (package_count > 0),
          total_quantity REAL NOT NULL CHECK (total_quantity >= 0),
          box_quantity INTEGER NOT NULL DEFAULT 0 CHECK (box_quantity >= 0),
          box_weight REAL NOT NULL DEFAULT 0 CHECK (box_weight >= 0),
          stock_quantity REAL,
          sale_price REAL,
          average_cost_with_tax REAL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL, transmission_event_id TEXT,
          FOREIGN KEY (conference_id)
            REFERENCES outgoing_invoice_conferences (id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        )
```

### Relações de outgoing_invoice_items

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  },
  {
    "id": 1,
    "seq": 0,
    "table": "outgoing_invoice_conferences",
    "from": "conference_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de outgoing_invoice_items

- **idx_outgoing_invoice_items_conference_created**: `CREATE INDEX idx_outgoing_invoice_items_conference_created<br>          ON outgoing_invoice_items (conference_id, created_at DESC, local_id DESC)`
- **idx_outgoing_invoice_items_product**: `CREATE INDEX idx_outgoing_invoice_items_product<br>          ON outgoing_invoice_items (user_id, store_id, conference_id, product_id)`
- **idx_outgoing_invoice_items_transmission_event**: `CREATE INDEX idx_outgoing_invoice_items_transmission_event<br>        ON outgoing_invoice_items (conference_id, transmission_event_id)`
- **sqlite_autoindex_outgoing_invoice_items_1**: `Índice automático da chave declarada no DDL.`

## main.production_entries

Lançamentos locais de produção vinculados a receita e produto; envio pela outbox.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| local_id | INTEGER | não | — | sim | INTERNAL | Identificador sequencial exclusivo do banco local; não substitui o event_id estável no servidor. | Não aceita NULL. |
| event_id | TEXT | não | — | — | INTERNAL | Identificador estável do evento lógico, reutilizado em retries para evitar duplicação. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| recipe_id | INTEGER | não | — | — | INTERNAL | Receita de produção na origem ERP. | Não aceita NULL. |
| recipe_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição da receita no lançamento. | Não aceita NULL. |
| product_id | INTEGER | não | — | — | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| product_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição do produto no momento do lançamento. | Não aceita NULL. |
| quantity_input | REAL | não | — | — | INTERNAL | Quantidade digitada pelo operador antes da conversão por embalagem. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de production_entries

```sql
CREATE TABLE production_entries (
          local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          event_id TEXT NOT NULL UNIQUE,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          recipe_id INTEGER NOT NULL,
          recipe_description TEXT NOT NULL,
          product_id INTEGER NOT NULL,
          product_description TEXT NOT NULL,
          quantity_input REAL NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        )
```

### Relações de production_entries

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de production_entries

- **idx_production_entries_recipe**: `CREATE INDEX idx_production_entries_recipe<br>          ON production_entries (user_id, store_id, recipe_id, product_id, created_at DESC)`
- **idx_production_entries_store_created**: `CREATE INDEX idx_production_entries_store_created<br>          ON production_entries (user_id, store_id, created_at DESC)`
- **sqlite_autoindex_production_entries_1**: `Índice automático da chave declarada no DDL.`

## main.production_recipe_inputs

Insumos da receita, conversão de embalagem e indicação de baixa de estoque.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| recipe_input_id | INTEGER | não | — | sim | INTERNAL | Identificador do insumo/resultado da receita na origem. | Não aceita NULL. |
| recipe_id | INTEGER | não | — | — | INTERNAL | Receita de produção na origem ERP. | Não aceita NULL. |
| store_id | INTEGER | não | — | sim | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| product_id | INTEGER | não | — | — | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| recipe_package_quantity | REAL | sim | — | — | INTERNAL | Quantidade por embalagem definida para o insumo da receita. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| product_package_quantity | REAL | sim | — | — | INTERNAL | Quantidade por embalagem do produto usada na conversão da receita. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| deduct_stock | INTEGER | não | 0 | — | INTERNAL | Indica baixa do estoque do insumo durante a produção. | Não aceita NULL. |
| conversion_factor | REAL | sim | — | — | INTERNAL | Fator usado na conversão da quantidade do insumo. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| synced_at | TEXT | não | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de production_recipe_inputs

```sql
CREATE TABLE production_recipe_inputs (
          recipe_input_id INTEGER NOT NULL,
          recipe_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          product_id INTEGER NOT NULL,
          recipe_package_quantity REAL,
          product_package_quantity REAL,
          deduct_stock INTEGER NOT NULL DEFAULT 0,
          conversion_factor REAL,
          synced_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (recipe_input_id, store_id),
          FOREIGN KEY (recipe_id, store_id)
            REFERENCES production_recipes (id, store_id)
            ON DELETE CASCADE
        )
```

### Relações de production_recipe_inputs

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "production_recipes",
    "from": "recipe_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  },
  {
    "id": 0,
    "seq": 1,
    "table": "production_recipes",
    "from": "store_id",
    "to": "store_id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de production_recipe_inputs

- **idx_production_recipe_inputs_recipe**: `CREATE INDEX idx_production_recipe_inputs_recipe<br>          ON production_recipe_inputs (store_id, recipe_id, product_id)`
- **sqlite_autoindex_production_recipe_inputs_1**: `Índice automático da chave declarada no DDL.`

## main.production_recipe_outputs

Produtos resultantes e rendimento da receita por loja.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| recipe_output_id | INTEGER | não | — | sim | INTERNAL | Identificador do insumo/resultado da receita na origem. | Não aceita NULL. |
| recipe_id | INTEGER | não | — | — | INTERNAL | Receita de produção na origem ERP. | Não aceita NULL. |
| store_id | INTEGER | não | — | sim | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| product_id | INTEGER | não | — | — | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| yield_quantity | REAL | sim | — | — | INTERNAL | Quantidade produzida pelo rendimento da receita. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| synced_at | TEXT | não | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de production_recipe_outputs

```sql
CREATE TABLE production_recipe_outputs (
          recipe_output_id INTEGER NOT NULL,
          recipe_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          product_id INTEGER NOT NULL,
          yield_quantity REAL,
          synced_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (recipe_output_id, store_id),
          FOREIGN KEY (recipe_id, store_id)
            REFERENCES production_recipes (id, store_id)
            ON DELETE CASCADE
        )
```

### Relações de production_recipe_outputs

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "production_recipes",
    "from": "recipe_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  },
  {
    "id": 0,
    "seq": 1,
    "table": "production_recipes",
    "from": "store_id",
    "to": "store_id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de production_recipe_outputs

- **idx_production_recipe_outputs_recipe**: `CREATE INDEX idx_production_recipe_outputs_recipe<br>          ON production_recipe_outputs (store_id, recipe_id, product_id)`
- **sqlite_autoindex_production_recipe_outputs_1**: `Índice automático da chave declarada no DDL.`

## main.production_recipes

Receitas de produção disponíveis na loja para lançamento offline.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| store_id | INTEGER | não | — | sim | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| description | TEXT | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| active_status | INTEGER | não | 1 | — | INTERNAL | Indica se o registro está ativo para uso funcional. | Não aceita NULL. |
| synced_at | TEXT | não | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de production_recipes

```sql
CREATE TABLE production_recipes (
          id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          description TEXT NOT NULL,
          active_status INTEGER NOT NULL DEFAULT 1,
          synced_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (id, store_id)
        )
```

### Chaves, restrições e índices de production_recipes

- **idx_production_recipes_store_active**: `CREATE INDEX idx_production_recipes_store_active<br>          ON production_recipes (store_id, active_status, description)`
- **sqlite_autoindex_production_recipes_1**: `Índice automático da chave declarada no DDL.`

## main.rupture_entries

Lançamentos locais de ruptura por produto/gôndola; o evento estável liga o lançamento à outbox.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| local_id | INTEGER | não | — | sim | INTERNAL | Identificador sequencial exclusivo do banco local; não substitui o event_id estável no servidor. | Não aceita NULL. |
| event_id | TEXT | não | — | — | INTERNAL | Identificador estável do evento lógico, reutilizado em retries para evitar duplicação. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| shelf_code | TEXT | não | — | — | INTERNAL | Identificação da gôndola usada no catálogo ou lançamento de ruptura. | Não aceita NULL. |
| product_id | INTEGER | não | — | — | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| barcode | TEXT | sim | — | — | INTERNAL | Código de barras do produto, preservado como texto quando o contrato permite zeros à esquerda. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| product_description | TEXT | não | — | — | INTERNAL | Fotografia da descrição do produto no momento do lançamento. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de rupture_entries

```sql
CREATE TABLE rupture_entries (
        local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        event_id TEXT NOT NULL UNIQUE,
        user_id INTEGER NOT NULL,
        store_id INTEGER NOT NULL,
        shelf_code TEXT NOT NULL,
        product_id INTEGER NOT NULL,
        barcode TEXT,
        product_description TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
      )
```

### Relações de rupture_entries

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de rupture_entries

- **idx_rupture_entries_product**: `CREATE INDEX idx_rupture_entries_product<br>        ON rupture_entries (user_id, store_id, shelf_code, product_id)`
- **idx_rupture_entries_store_created**: `CREATE INDEX idx_rupture_entries_store_created<br>        ON rupture_entries (user_id, store_id, created_at DESC)`
- **sqlite_autoindex_rupture_entries_1**: `Índice automático da chave declarada no DDL.`

## main.sync_jobs

Coordenação persistente de jobs de sincronização com checkpoints, progresso, lease e cancelamento.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| job_id | TEXT | não | — | sim | INTERNAL | Ação/job ao qual pertence a configuração ou execução; consulte o tipo e a relação física. | Não aceita NULL. |
| job_type | TEXT | não | — | — | INTERNAL | Tipo de trabalho de sincronização persistente. | Não aceita NULL. |
| reason | TEXT | não | — | — | INTERNAL | Motivo da ação, execução ou disparo no contexto da tabela. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| store_id | INTEGER | sim | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| status | TEXT | não | — | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| phase | TEXT | não | — | — | INTERNAL | Etapa atual da execução do job. | Não aceita NULL. |
| total_operations | INTEGER | não | 0 | — | INTERNAL | Quantidade total/concluída de operações do job. | Não aceita NULL. |
| completed_operations | INTEGER | não | 0 | — | INTERNAL | Quantidade total/concluída de operações do job. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| started_at | TEXT | sim | — | — | INTERNAL | Instante de início do processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| completed_at | TEXT | sim | — | — | INTERNAL | Instante de término do processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| attempt_count | INTEGER | não | 0 | — | INTERNAL | Número de tentativas de execução ou transmissão já registradas. | Não aceita NULL. |
| next_attempt_at | TEXT | sim | — | — | INTERNAL | Instante a partir do qual uma nova tentativa pode ser executada. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| last_error_message | TEXT | sim | — | — | INTERNAL | Mensagem da última falha conhecida; revisar dados operacionais antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| error_class | TEXT | não | 'none' | — | INTERNAL | Classe de falha usada para decidir recuperação, retry ou intervenção. | Não aceita NULL. |
| checkpoint_json | TEXT | sim | — | — | INTERNAL | Checkpoint serializado usado para retomar o job de sincronização. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| execution_id | TEXT | sim | — | — | INTERNAL | Identidade da tentativa de execução, usada para rejeitar resultados de executores antigos. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| lease_expires_at | TEXT | sim | — | — | INTERNAL | Prazo da posse do executor; após expirar permite recuperação controlada. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| cancel_requested_at | TEXT | sim | — | — | INTERNAL | Instante da solicitação de cancelamento, que deve ser conciliada pelo executor. | A ação indicada por este campo ainda não ocorreu ou não foi registrada. |
| result_acknowledged_at | TEXT | sim | — | — | INTERNAL | Instante em que o resultado foi reconhecido pelo fluxo consumidor. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| trigger_source | TEXT | não | 'user' | — | INTERNAL | Origem do disparo: usuário, recuperação ou mecanismo automático conforme contrato do job. | Não aceita NULL. |
| operation_progress_json | TEXT | não | '[]' | — | INTERNAL | Progresso serializado por operação do job de sincronização. | Não aceita NULL. |

### DDL de sync_jobs

```sql
CREATE TABLE sync_jobs (
        job_id TEXT PRIMARY KEY NOT NULL,
        job_type TEXT NOT NULL CHECK (job_type IN ('full', 'push')),
        reason TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        store_id INTEGER,
        status TEXT NOT NULL CHECK (
          status IN (
            'pending',
            'running',
            'waiting_network',
            'waiting_auth',
            'retry',
            'cancelling',
            'success',
            'failed',
            'cancelled'
          )
        ),
        phase TEXT NOT NULL,
        total_operations INTEGER NOT NULL DEFAULT 0,
        completed_operations INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        started_at TEXT,
        updated_at TEXT NOT NULL,
        completed_at TEXT,
        attempt_count INTEGER NOT NULL DEFAULT 0,
        next_attempt_at TEXT,
        last_error_message TEXT,
        error_class TEXT NOT NULL DEFAULT 'none' CHECK (
          error_class IN (
            'none',
            'network',
            'timeout',
            'http_transient',
            'http_permanent',
            'auth',
            'conflict',
            'validation',
            'sqlite',
            'unknown'
          )
        ),
        checkpoint_json TEXT,
        execution_id TEXT,
        lease_expires_at TEXT,
        cancel_requested_at TEXT,
        result_acknowledged_at TEXT
      , trigger_source TEXT NOT NULL DEFAULT 'user' CHECK (trigger_source = 'user'), operation_progress_json TEXT NOT NULL DEFAULT '[]')
```

### Chaves, restrições e índices de sync_jobs

- **idx_sync_jobs_runnable**: `CREATE INDEX idx_sync_jobs_runnable<br>        ON sync_jobs (status, next_attempt_at, created_at)`
- **idx_sync_jobs_user_history**: `CREATE INDEX idx_sync_jobs_user_history<br>        ON sync_jobs (user_id, created_at DESC)`
- **sqlite_autoindex_sync_jobs_1**: `Índice automático da chave declarada no DDL.`
- **uq_sync_jobs_active_installation**: `CREATE UNIQUE INDEX uq_sync_jobs_active_installation<br>        ON sync_jobs ((1))<br>        WHERE status IN (<br>          'pending', 'running', 'waiting_network', 'waiting_auth', 'retry', 'cancelling'<br>        )`

## main.sync_outbox_events

Fila durável de eventos de negócio: payload, identidade, autorização, lease e confirmação do servidor.

Responsável: **PDT Mobile** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| event_id | TEXT | não | — | sim | INTERNAL | Identificador estável do evento lógico, reutilizado em retries para evitar duplicação. | Não aceita NULL. |
| batch_id | TEXT | sim | — | — | INTERNAL | Agrupamento de eventos enviados na mesma rodada/lote. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| event_type | TEXT | não | — | — | INTERNAL | Discriminador do evento de negócio, autenticação ou auditoria. | Não aceita NULL. |
| aggregate_type | TEXT | não | — | — | INTERNAL | Tipo do agregado de negócio ao qual pertence o evento. | Não aceita NULL. |
| aggregate_key | TEXT | não | — | — | INTERNAL | Chave estável do agregado usado na coordenação da transmissão. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| device_id | TEXT | não | — | — | INTERNAL | Dispositivo relacionado; a representação depende do contrato e da chave da tabela de destino. | Não aceita NULL. |
| schema_version | INTEGER | não | — | — | INTERNAL | Versão do formato do documento, evento ou layout serializado. | Não aceita NULL. |
| payload_json | TEXT | não | — | — | RESTRICTED | Payload serializado da requisição/evento; pode conter dados pessoais e operacionais. | Não aceita NULL. |
| payload_hash | TEXT | não | — | — | RESTRICTED | Resumo do payload usado para verificar consistência e idempotência. | Não aceita NULL. |
| status | TEXT | não | — | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| failure_class | TEXT | não | 'none' | — | INTERNAL | Classe de falha usada para decidir recuperação, retry ou intervenção. | Não aceita NULL. |
| attempt_count | INTEGER | não | 0 | — | INTERNAL | Número de tentativas de execução ou transmissão já registradas. | Não aceita NULL. |
| last_attempt_at | TEXT | sim | — | — | INTERNAL | Instante da tentativa mais recente. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| next_attempt_at | TEXT | sim | — | — | INTERNAL | Instante a partir do qual uma nova tentativa pode ser executada. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| locked_at | TEXT | sim | — | — | INTERNAL | Instante da aquisição da trava de execução. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| locked_by | TEXT | sim | — | — | INTERNAL | Identidade do executor que possui a trava/lease atual. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| last_http_status | INTEGER | sim | — | — | INTERNAL | Último código HTTP recebido na tentativa de envio. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| last_error_code | TEXT | sim | — | — | INTERNAL | Código estável da última falha conhecida. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| last_error_message | TEXT | sim | — | — | INTERNAL | Mensagem da última falha conhecida; revisar dados operacionais antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| server_ack_status | TEXT | sim | — | — | INTERNAL | Confirmação do servidor usada para distinguir envio de processamento confirmado. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| server_receipt_id | TEXT | sim | — | — | INTERNAL | Identificador do recibo de processamento retornado pelo servidor. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| server_processed_at | TEXT | sim | — | — | INTERNAL | Instante em que o servidor confirmou o processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| lease_expires_at | TEXT | sim | — | — | INTERNAL | Prazo da posse do executor; após expirar permite recuperação controlada. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| authorization_revision | INTEGER | não | 0 | — | INTERNAL | Revisão da autorização usada para reconciliar escopos e eventos offline. | Não aceita NULL. |

### DDL de sync_outbox_events

```sql
CREATE TABLE sync_outbox_events (
          event_id TEXT PRIMARY KEY NOT NULL,
          batch_id TEXT,
          event_type TEXT NOT NULL,
          aggregate_type TEXT NOT NULL,
          aggregate_key TEXT NOT NULL,
          store_id INTEGER NOT NULL,
          user_id INTEGER NOT NULL,
          device_id TEXT NOT NULL,
          schema_version INTEGER NOT NULL,
          payload_json TEXT NOT NULL,
          payload_hash TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('pending', 'sending', 'success', 'failed')),
          failure_class TEXT NOT NULL DEFAULT 'none' CHECK (failure_class IN ('none', 'temporary', 'permanent')),
          attempt_count INTEGER NOT NULL DEFAULT 0,
          last_attempt_at TEXT,
          next_attempt_at TEXT,
          locked_at TEXT,
          locked_by TEXT,
          last_http_status INTEGER,
          last_error_code TEXT,
          last_error_message TEXT,
          server_ack_status TEXT,
          server_receipt_id TEXT,
          server_processed_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        , lease_expires_at TEXT, authorization_revision INTEGER NOT NULL DEFAULT 0)
```

### Chaves, restrições e índices de sync_outbox_events

- **idx_sync_outbox_events_aggregate**: `CREATE INDEX idx_sync_outbox_events_aggregate<br>          ON sync_outbox_events (aggregate_type, aggregate_key)`
- **idx_sync_outbox_events_batch**: `CREATE INDEX idx_sync_outbox_events_batch<br>          ON sync_outbox_events (batch_id)`
- **idx_sync_outbox_events_dispatch**: `CREATE INDEX idx_sync_outbox_events_dispatch<br>          ON sync_outbox_events (status, failure_class, next_attempt_at, store_id, user_id, created_at)`
- **idx_sync_outbox_events_lease**: `CREATE INDEX idx_sync_outbox_events_lease<br>        ON sync_outbox_events (status, lease_expires_at)`
- **idx_sync_outbox_retry_eligible**: `CREATE INDEX idx_sync_outbox_retry_eligible<br>        ON sync_outbox_events (<br>          status,<br>          next_attempt_at,<br>          store_id,<br>          event_type,<br>          created_at,<br>          event_id<br>        )`
- **sqlite_autoindex_sync_outbox_events_1**: `Índice automático da chave declarada no DDL.`
- **trg_incoming_invoice_outbox_insert**: `CREATE TRIGGER trg_incoming_invoice_outbox_insert<br>      AFTER INSERT ON sync_outbox_events<br>      WHEN NEW.event_type = 'incoming_invoice.conference.submitted'<br>      BEGIN<br>        UPDATE incoming_invoice_conferences<br>        SET transmission_status = CASE NEW.status<br>              WHEN 'success' THEN 'sent'<br>              WHEN 'failed' THEN 'failed'<br>              WHEN 'sending' THEN 'sending'<br>              ELSE 'pending'<br>            END,<br>            updated_at = NEW.updated_at<br>        WHERE current_event_id = NEW.event_id;<br>      END`
- **trg_incoming_invoice_outbox_update**: `CREATE TRIGGER trg_incoming_invoice_outbox_update<br>      AFTER UPDATE OF status ON sync_outbox_events<br>      WHEN NEW.event_type = 'incoming_invoice.conference.submitted'<br>      BEGIN<br>        UPDATE incoming_invoice_conferences<br>        SET transmission_status = CASE NEW.status<br>              WHEN 'success' THEN 'sent'<br>              WHEN 'failed' THEN 'failed'<br>              WHEN 'sending' THEN 'sending'<br>              ELSE 'pending'<br>            END,<br>            updated_at = NEW.updated_at<br>        WHERE current_event_id = NEW.event_id;<br>      END`
- **trg_outgoing_invoice_outbox_insert**: `CREATE TRIGGER trg_outgoing_invoice_outbox_insert<br>      AFTER INSERT ON sync_outbox_events<br>      WHEN NEW.event_type = 'outgoing_invoice.conference.submitted'<br>      BEGIN<br>        UPDATE outgoing_invoice_conferences<br>        SET transmission_status = CASE NEW.status<br>              WHEN 'success' THEN 'sent'<br>              WHEN 'failed' THEN 'failed'<br>              WHEN 'sending' THEN 'sending'<br>              ELSE 'pending'<br>            END,<br>            updated_at = NEW.updated_at<br>        WHERE current_event_id = NEW.event_id;<br>      END`
- **trg_outgoing_invoice_outbox_update**: `CREATE TRIGGER trg_outgoing_invoice_outbox_update<br>      AFTER UPDATE OF status ON sync_outbox_events<br>      WHEN NEW.event_type = 'outgoing_invoice.conference.submitted'<br>      BEGIN<br>        UPDATE outgoing_invoice_conferences<br>        SET transmission_status = CASE NEW.status<br>              WHEN 'success' THEN 'sent'<br>              WHEN 'failed' THEN 'failed'<br>              WHEN 'sending' THEN 'sending'<br>              ELSE 'pending'<br>            END,<br>            updated_at = NEW.updated_at<br>        WHERE current_event_id = NEW.event_id;<br>      END`

## main.sync_runs

Diagnóstico de execuções de sincronização, cursores, origem e resultado.

Responsável: **PDT Mobile** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| run_type | TEXT | não | — | — | INTERNAL | Tipo de execução de sincronização registrado. | Não aceita NULL. |
| scope | TEXT | não | — | — | INTERNAL | Escopo de configuração ou de sincronização no respectivo domínio. | Não aceita NULL. |
| store_id | INTEGER | sim | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| user_id | INTEGER | sim | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| trigger_source | TEXT | não | 'system' | — | INTERNAL | Origem do disparo: usuário, recuperação ou mecanismo automático conforme contrato do job. | Não aceita NULL. |
| status | TEXT | não | — | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| started_at | TEXT | não | — | — | INTERNAL | Instante de início do processamento. | Não aceita NULL. |
| finished_at | TEXT | sim | — | — | INTERNAL | Instante de término do processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| cursor_in | TEXT | sim | — | — | INTERNAL | Cursor opaco de entrada/saída usado na sincronização incremental. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| cursor_out | TEXT | sim | — | — | INTERNAL | Cursor opaco de entrada/saída usado na sincronização incremental. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| request_payload_json | TEXT | sim | — | — | RESTRICTED | Payload serializado da requisição/evento; pode conter dados pessoais e operacionais. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| response_payload_json | TEXT | sim | — | — | RESTRICTED | Resposta serializada recebida do processamento; conteúdo de acesso restrito. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| error_code | TEXT | sim | — | — | INTERNAL | Código estável da falha para tratamento e diagnóstico. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| error_message | TEXT | sim | — | — | INTERNAL | Mensagem diagnóstica da falha; pode conter contexto operacional e requer revisão antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de sync_runs

```sql
CREATE TABLE sync_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        run_type TEXT NOT NULL CHECK (run_type IN ('push', 'pull', 'reconcile')),
        scope TEXT NOT NULL,
        store_id INTEGER,
        user_id INTEGER,
        trigger_source TEXT NOT NULL DEFAULT 'system',
        status TEXT NOT NULL CHECK (status IN ('started', 'success', 'partial', 'failed')),
        started_at TEXT NOT NULL,
        finished_at TEXT,
        cursor_in TEXT,
        cursor_out TEXT,
        request_payload_json TEXT,
        response_payload_json TEXT,
        error_code TEXT,
        error_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
```

### Chaves, restrições e índices de sync_runs

- **idx_sync_runs_scope**: `CREATE INDEX idx_sync_runs_scope<br>        ON sync_runs (scope, store_id, user_id, started_at DESC)`
- **idx_sync_runs_status**: `CREATE INDEX idx_sync_runs_status<br>        ON sync_runs (run_type, status, started_at DESC)`

## main.transmission_job_items

Item individual de uma transmissão e vínculo ao lançamento/evento local.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| job_id | TEXT | não | — | — | INTERNAL | Ação/job ao qual pertence a configuração ou execução; consulte o tipo e a relação física. | Não aceita NULL. |
| local_item_id | TEXT | não | — | — | INTERNAL | Identidade do lançamento local associado ao item de transmissão. | Não aceita NULL. |
| event_id | TEXT | não | — | — | INTERNAL | Identificador estável do evento lógico, reutilizado em retries para evitar duplicação. | Não aceita NULL. |
| routine_code | TEXT | não | — | — | INTERNAL | Código funcional da rotina operacional transmitida. | Não aceita NULL. |
| status | TEXT | não | 'pending' | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| attempt_count | INTEGER | não | 0 | — | INTERNAL | Número de tentativas de execução ou transmissão já registradas. | Não aceita NULL. |
| last_attempt_at | TEXT | sim | — | — | INTERNAL | Instante da tentativa mais recente. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| transmitted_at | TEXT | sim | — | — | INTERNAL | Instante da confirmação de transmissão do item. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| remote_id | TEXT | sim | — | — | INTERNAL | Identificador remoto retornado pela operação concluída. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| last_error | TEXT | sim | — | — | INTERNAL | Mensagem da última falha conhecida; revisar dados operacionais antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| last_error_class | TEXT | não | 'none' | — | INTERNAL | Classe de falha usada para decidir recuperação, retry ou intervenção. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de transmission_job_items

```sql
CREATE TABLE transmission_job_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id TEXT NOT NULL,
        local_item_id TEXT NOT NULL,
        event_id TEXT NOT NULL,
        routine_code TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (
          status IN (
            'pending',
            'transmitting',
            'transmitted',
            'retry',
            'failed',
            'cancelled'
          )
        ),
        attempt_count INTEGER NOT NULL DEFAULT 0,
        last_attempt_at TEXT,
        transmitted_at TEXT,
        remote_id TEXT,
        last_error TEXT,
        last_error_class TEXT NOT NULL DEFAULT 'none',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (job_id) REFERENCES transmission_jobs(job_id) ON DELETE CASCADE,
        FOREIGN KEY (event_id) REFERENCES sync_outbox_events(event_id) ON DELETE CASCADE,
        UNIQUE (job_id, event_id)
      )
```

### Relações de transmission_job_items

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "sync_outbox_events",
    "from": "event_id",
    "to": "event_id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  },
  {
    "id": 1,
    "seq": 0,
    "table": "transmission_jobs",
    "from": "job_id",
    "to": "job_id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de transmission_job_items

- **idx_transmission_job_items_event**: `CREATE INDEX idx_transmission_job_items_event<br>        ON transmission_job_items (event_id, status)`
- **idx_transmission_job_items_job_status**: `CREATE INDEX idx_transmission_job_items_job_status<br>        ON transmission_job_items (job_id, status, id)`
- **sqlite_autoindex_transmission_job_items_1**: `Índice automático da chave declarada no DDL.`
- **uq_transmission_active_event**: `CREATE UNIQUE INDEX uq_transmission_active_event<br>        ON transmission_job_items (event_id)<br>        WHERE status IN ('pending', 'transmitting', 'retry')`

## main.transmission_jobs

Coordenação persistente de transmissão por rotina, contadores, trava e confirmação de resultado.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| job_id | TEXT | não | — | sim | INTERNAL | Ação/job ao qual pertence a configuração ou execução; consulte o tipo e a relação física. | Não aceita NULL. |
| routine_code | TEXT | não | — | — | INTERNAL | Código funcional da rotina operacional transmitida. | Não aceita NULL. |
| routine_label | TEXT | não | — | — | INTERNAL | Nome da rotina apresentado no acompanhamento da transmissão. | Não aceita NULL. |
| event_type_prefix | TEXT | não | — | — | INTERNAL | Prefixo usado para identificar os eventos da rotina na outbox. | Não aceita NULL. |
| aggregate_key_prefix | TEXT | sim | — | — | INTERNAL | Prefixo do agregado usado na seleção dos eventos da rotina. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| status | TEXT | não | — | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| triggered_by_user_id | INTEGER | sim | — | — | INTERNAL | Usuário que solicitou a transmissão da rotina. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| total_items | INTEGER | não | 0 | — | INTERNAL | Contador de itens no estado indicado do job de transmissão. | Não aceita NULL. |
| transmitted_items | INTEGER | não | 0 | — | INTERNAL | Contador de itens no estado indicado do job de transmissão. | Não aceita NULL. |
| failed_items | INTEGER | não | 0 | — | INTERNAL | Contador de itens no estado indicado do job de transmissão. | Não aceita NULL. |
| pending_items | INTEGER | não | 0 | — | INTERNAL | Contador de itens no estado indicado do job de transmissão. | Não aceita NULL. |
| progress_percent | INTEGER | não | 0 | — | INTERNAL | Percentual de progresso da transmissão, de acordo com os contadores persistidos. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| started_at | TEXT | sim | — | — | INTERNAL | Instante de início do processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| completed_at | TEXT | sim | — | — | INTERNAL | Instante de término do processamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| cancel_requested_at | TEXT | sim | — | — | INTERNAL | Instante da solicitação de cancelamento, que deve ser conciliada pelo executor. | A ação indicada por este campo ainda não ocorreu ou não foi registrada. |
| cancelled_at | TEXT | sim | — | — | INTERNAL | Instante da efetivação do cancelamento do job. | A ação indicada por este campo ainda não ocorreu ou não foi registrada. |
| last_error | TEXT | sim | — | — | INTERNAL | Mensagem da última falha conhecida; revisar dados operacionais antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| last_error_class | TEXT | não | 'none' | — | INTERNAL | Classe de falha usada para decidir recuperação, retry ou intervenção. | Não aceita NULL. |
| attempt_count | INTEGER | não | 0 | — | INTERNAL | Número de tentativas de execução ou transmissão já registradas. | Não aceita NULL. |
| next_attempt_at | TEXT | sim | — | — | INTERNAL | Instante a partir do qual uma nova tentativa pode ser executada. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| execution_id | TEXT | sim | — | — | INTERNAL | Identidade da tentativa de execução, usada para rejeitar resultados de executores antigos. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| lock_owner | TEXT | sim | — | — | INTERNAL | Identidade do executor que possui a trava/lease atual. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| lock_expires_at | TEXT | sim | — | — | INTERNAL | Prazo da posse do executor; após expirar permite recuperação controlada. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| result_acknowledged_at | TEXT | sim | — | — | INTERNAL | Instante em que o resultado foi reconhecido pelo fluxo consumidor. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| trigger_source | TEXT | não | 'user' | — | INTERNAL | Origem do disparo: usuário, recuperação ou mecanismo automático conforme contrato do job. | Não aceita NULL. |

### DDL de transmission_jobs

```sql
CREATE TABLE transmission_jobs (
        job_id TEXT PRIMARY KEY NOT NULL,
        routine_code TEXT NOT NULL,
        routine_label TEXT NOT NULL,
        event_type_prefix TEXT NOT NULL,
        aggregate_key_prefix TEXT,
        status TEXT NOT NULL CHECK (
          status IN (
            'pending',
            'running',
            'waiting_network',
            'retry',
            'cancelling',
            'success',
            'partial_success',
            'failed',
            'cancelled'
          )
        ),
        triggered_by_user_id INTEGER,
        store_id INTEGER NOT NULL,
        total_items INTEGER NOT NULL DEFAULT 0 CHECK (total_items >= 0),
        transmitted_items INTEGER NOT NULL DEFAULT 0 CHECK (transmitted_items >= 0),
        failed_items INTEGER NOT NULL DEFAULT 0 CHECK (failed_items >= 0),
        pending_items INTEGER NOT NULL DEFAULT 0 CHECK (pending_items >= 0),
        progress_percent INTEGER NOT NULL DEFAULT 0 CHECK (
          progress_percent >= 0 AND progress_percent <= 100
        ),
        created_at TEXT NOT NULL,
        started_at TEXT,
        updated_at TEXT NOT NULL,
        completed_at TEXT,
        cancel_requested_at TEXT,
        cancelled_at TEXT,
        last_error TEXT,
        last_error_class TEXT NOT NULL DEFAULT 'none' CHECK (
          last_error_class IN (
            'none',
            'network',
            'timeout',
            'http_transient',
            'device_auth',
            'device_revoked',
            'validation',
            'permission',
            'conflict',
            'business',
            'sqlite',
            'unknown'
          )
        ),
        attempt_count INTEGER NOT NULL DEFAULT 0,
        next_attempt_at TEXT,
        execution_id TEXT,
        lock_owner TEXT,
        lock_expires_at TEXT,
        result_acknowledged_at TEXT,
        trigger_source TEXT NOT NULL DEFAULT 'user' CHECK (
          trigger_source IN ('user', 'auto_after_save')
        )
      )
```

### Chaves, restrições e índices de transmission_jobs

- **idx_transmission_jobs_history**: `CREATE INDEX idx_transmission_jobs_history<br>        ON transmission_jobs (triggered_by_user_id, created_at DESC)`
- **idx_transmission_jobs_live_execution**: `CREATE INDEX idx_transmission_jobs_live_execution<br>        ON transmission_jobs (status, lock_expires_at, created_at)`
- **idx_transmission_jobs_runnable**: `CREATE INDEX idx_transmission_jobs_runnable<br>        ON transmission_jobs (status, next_attempt_at, created_at)`
- **sqlite_autoindex_transmission_jobs_1**: `Índice automático da chave declarada no DDL.`
- **uq_transmission_jobs_active_installation**: `CREATE UNIQUE INDEX uq_transmission_jobs_active_installation<br>        ON transmission_jobs ((1))<br>        WHERE status IN (<br>          'pending', 'running', 'waiting_network', 'retry', 'cancelling'<br>        )`

## main.user_permission_scopes

Cache de concessões funcionais por usuário, globais ou limitadas a loja.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| permission_code | TEXT | não | — | — | INTERNAL | Código funcional exigido para acesso ao recurso. | Não aceita NULL. |
| permission_group_path | TEXT | sim | — | — | INTERNAL | Caminho de agrupamento da permissão no catálogo administrativo. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| use_store_permission | INTEGER | não | 0 | — | INTERNAL | Indica se a permissão exige avaliação do escopo de loja. | Não aceita NULL. |
| global_access | INTEGER | não | 0 | — | INTERNAL | Concessão sem restrição a uma loja específica no contexto da permissão. | Não aceita NULL. |
| store_id | INTEGER | sim | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| synced_at | TEXT | não | — | — | INTERNAL | Instante da sincronização do registro com a origem/servidor. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de user_permission_scopes

```sql
CREATE TABLE user_permission_scopes (
        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        user_id INTEGER NOT NULL,
        permission_code TEXT NOT NULL,
        permission_group_path TEXT,
        use_store_permission INTEGER NOT NULL DEFAULT 0,
        global_access INTEGER NOT NULL DEFAULT 0,
        store_id INTEGER,
        synced_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (user_id, permission_code, store_id),
        FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
      )
```

### Relações de user_permission_scopes

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de user_permission_scopes

- **idx_user_permission_scopes_store**: `CREATE INDEX idx_user_permission_scopes_store<br>        ON user_permission_scopes (user_id, store_id)`
- **idx_user_permission_scopes_user**: `CREATE INDEX idx_user_permission_scopes_user<br>        ON user_permission_scopes (user_id, permission_code)`
- **sqlite_autoindex_user_permission_scopes_1**: `Índice automático da chave declarada no DDL.`

## main.user_preferences

Preferências locais por usuário e chave.

Responsável: **PDT Mobile** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/mobile/src/database/documentation.json).

Criado e evoluído pelas migrations SQLite. Cache é reconciliado com o servidor; lançamentos, outbox e jobs devem preservar eventos pendentes e confirmações durante recuperação ou upgrade. Não apagar o banco para resolver falhas de envio.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | INTEGER | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| user_id | INTEGER | não | — | — | INTERNAL | Usuário associado ao registro ou à operação; consulte a relação física quando existir. | Não aceita NULL. |
| preference_key | TEXT | não | — | — | INTERNAL | Chave funcional da preferência local. | Não aceita NULL. |
| preference_value | TEXT | não | — | — | INTERNAL | Valor serializado da preferência local, interpretado pela chave. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updated_at | TEXT | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### DDL de user_preferences

```sql
CREATE TABLE user_preferences (
        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        user_id INTEGER NOT NULL,
        preference_key TEXT NOT NULL,
        preference_value TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE,
        UNIQUE (user_id, preference_key)
      )
```

### Relações de user_preferences

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "auth_users",
    "from": "user_id",
    "to": "id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de user_preferences

- **idx_user_preferences_user**: `CREATE INDEX idx_user_preferences_user<br>        ON user_preferences (user_id, preference_key)`
- **sqlite_autoindex_user_preferences_1**: `Índice automático da chave declarada no DDL.`
