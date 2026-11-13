# Banco: display-cache

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [main.product_images](#mainproduct_images)
- [main.product_items](#mainproduct_items)
- [main.product_listings](#mainproduct_listings)
- [main.product_revisions](#mainproduct_revisions)
- [main.product_sync_diagnostics](#mainproduct_sync_diagnostics)

## main.product_images

Cache local de imagens por hash, caminho, tamanho e estado de validação.

Responsável: **PDT Display** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/pdt-display/src/content/database.documentation.json).

Criado pelo inicializador de produtos da TV. Snapshots são preparados em staging e ativados após validação; revisão anterior e arquivos órfãos seguem a limpeza do cache.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| imghash | TEXT | não | — | sim | RESTRICTED | Hash de conteúdo usado para identificar e deduplicar a imagem. | Não aceita NULL. |
| local_path | TEXT | não | — | — | INTERNAL | Caminho do arquivo no armazenamento privado do dispositivo. | Não aceita NULL. |
| size_bytes | INTEGER | não | — | — | INTERNAL | Tamanho do arquivo em bytes. | Não aceita NULL. |
| mime_type | TEXT | não | — | — | INTERNAL | Tipo MIME do arquivo ou artefato. | Não aceita NULL. |
| status | TEXT | não | — | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| validated_at | TEXT | sim | — | — | INTERNAL | Instante em que a imagem baixada para o imghash esperado passou na conferência de existência e tamanho. | Nenhuma validação anterior registrada para a imagem. Use status para saber se a imagem está válida agora. |

### DDL de product_images

```sql
CREATE TABLE product_images (
            imghash TEXT PRIMARY KEY NOT NULL,
            local_path TEXT NOT NULL,
            size_bytes INTEGER NOT NULL,
            mime_type TEXT NOT NULL,
            status TEXT NOT NULL CHECK (
              status IN ('EXPECTED', 'DOWNLOADING', 'VALIDATED', 'INVALID')
            ),
            created_at TEXT NOT NULL,
            validated_at TEXT
          )
```

### Chaves, restrições e índices de product_images

- **sqlite_autoindex_product_images_1**: `Índice automático da chave declarada no DDL.`

## main.product_items

Produtos de cada listagem/revisão, preços textuais, destaque e referência à imagem validada.

Responsável: **PDT Display** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/pdt-display/src/content/database.documentation.json).

Criado pelo inicializador de produtos da TV. Snapshots são preparados em staging e ativados após validação; revisão anterior e arquivos órfãos seguem a limpeza do cache.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| revision | TEXT | não | — | sim | INTERNAL | Revisão usada para detectar alteração concorrente ou identificar um snapshot. | Não aceita NULL. |
| listing_id | TEXT | não | — | sim | INTERNAL | Listagem de produtos que contém o item ou atribuição. | Não aceita NULL. |
| product_id | INTEGER | não | — | sim | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| descricao_loja_virtual | TEXT | sim | — | — | INTERNAL | Descrição comercial do produto para loja virtual, quando disponibilizada na origem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| descricao_completa | TEXT | não | — | — | INTERNAL | Descrição completa do produto recebida da origem. | Não aceita NULL. |
| descricao | TEXT | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| codigo_barras | TEXT | não | — | — | INTERNAL | Código de barras do produto, preservado como texto quando o contrato permite zeros à esquerda. | Não aceita NULL. |
| preco_normal | TEXT | sim | — | — | INTERNAL | Preço da modalidade indicada, preservado como texto no snapshot para apresentação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| preco_oferta | TEXT | sim | — | — | INTERNAL | Preço da modalidade indicada, preservado como texto no snapshot para apresentação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| preco_connect | TEXT | sim | — | — | INTERNAL | Preço da modalidade indicada, preservado como texto no snapshot para apresentação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| em_oferta | INTEGER | não | — | — | INTERNAL | Indica que o produto participa de uma oferta na origem. | Não aceita NULL. |
| destaque | INTEGER | não | — | — | INTERNAL | Indica produto em destaque na apresentação da listagem. | Não aceita NULL. |
| possui_imagem | INTEGER | não | — | — | INTERNAL | Indica disponibilidade de imagem no snapshot do produto. | Não aceita NULL. |
| imghash | TEXT | sim | — | — | RESTRICTED | Hash de conteúdo usado para identificar e deduplicar a imagem. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| image_size_bytes | INTEGER | sim | — | — | INTERNAL | Tamanho esperado do arquivo da imagem em bytes. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| image_mime_type | TEXT | sim | — | — | INTERNAL | Tipo MIME esperado para a imagem do produto. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |

### DDL de product_items

```sql
CREATE TABLE product_items (
            revision TEXT NOT NULL,
            listing_id TEXT NOT NULL,
            product_id INTEGER NOT NULL,
            descricao_loja_virtual TEXT,
            descricao_completa TEXT NOT NULL,
            descricao TEXT NOT NULL,
            codigo_barras TEXT NOT NULL,
            preco_normal TEXT,
            preco_oferta TEXT,
            preco_connect TEXT,
            em_oferta INTEGER NOT NULL,
            destaque INTEGER NOT NULL,
            possui_imagem INTEGER NOT NULL,
            imghash TEXT,
            image_size_bytes INTEGER,
            image_mime_type TEXT,
            PRIMARY KEY (revision, listing_id, product_id),
            FOREIGN KEY (revision, listing_id)
              REFERENCES product_listings(revision, listing_id)
              ON DELETE CASCADE,
            FOREIGN KEY (imghash) REFERENCES product_images(imghash)
              ON DELETE RESTRICT
          )
```

### Relações de product_items

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "product_images",
    "from": "imghash",
    "to": "imghash",
    "on_update": "NO ACTION",
    "on_delete": "RESTRICT",
    "match": "NONE"
  },
  {
    "id": 1,
    "seq": 0,
    "table": "product_listings",
    "from": "revision",
    "to": "revision",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  },
  {
    "id": 1,
    "seq": 1,
    "table": "product_listings",
    "from": "listing_id",
    "to": "listing_id",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de product_items

- **product_items_image_idx**: `CREATE INDEX product_items_image_idx<br>            ON product_items(imghash)`
- **sqlite_autoindex_product_items_1**: `Índice automático da chave declarada no DDL.`

## main.product_listings

Listagens de produtos pertencentes a uma revisão, com atribuição e ordem de exibição.

Responsável: **PDT Display** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/pdt-display/src/content/database.documentation.json).

As listagens são gravadas para a revisão STAGING e lidas pela revisão ACTIVE. A exclusão de uma revisão remove suas listagens por cascata.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| revision | TEXT | não | — | sim | INTERNAL | Identificador do snapshot de produtos recebido no manifesto, separado da revisão numérica da programação. | Não aceita NULL. |
| listing_id | TEXT | não | — | sim | INTERNAL | Listagem de produtos que contém o item ou atribuição. | Não aceita NULL. |
| assignment_id | TEXT | não | — | — | INTERNAL | Atribuição da listagem ao Display que originou o snapshot local. | Não aceita NULL. |
| description | TEXT | não | — | — | INTERNAL | Descrição funcional apresentada ao usuário ou retornada pela origem. | Não aceita NULL. |
| store_id | INTEGER | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| store_description | TEXT | sim | — | — | INTERNAL | Descrição da loja recebida no snapshot. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| store_name | TEXT | sim | — | — | INTERNAL | Nome comercial da loja usado na apresentação. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| position | INTEGER | não | — | — | INTERNAL | Posição ordenada no conjunto; a constraint física define os limites aceitos. | Não aceita NULL. |
| status | TEXT | não | — | — | INTERNAL | Estado da listagem no manifesto. A publicação local é definida pelo status da revisão em product_revisions. | Não aceita NULL. |
| listing_revision | TEXT | não | — | — | INTERNAL | Revisão da listagem usada para conferir consistência do snapshot. | Não aceita NULL. |
| generated_at | TEXT | não | — | — | INTERNAL | Instante de geração do snapshot na origem. | Não aceita NULL. |

### DDL de product_listings

```sql
CREATE TABLE product_listings (
            revision TEXT NOT NULL,
            listing_id TEXT NOT NULL,
            assignment_id TEXT NOT NULL,
            description TEXT NOT NULL,
            store_id INTEGER NOT NULL,
            store_description TEXT,
            store_name TEXT,
            position INTEGER NOT NULL,
            status TEXT NOT NULL,
            listing_revision TEXT NOT NULL,
            generated_at TEXT NOT NULL,
            PRIMARY KEY (revision, listing_id),
            FOREIGN KEY (revision) REFERENCES product_revisions(revision)
              ON DELETE CASCADE
          )
```

### Relações de product_listings

```json
[
  {
    "id": 0,
    "seq": 0,
    "table": "product_revisions",
    "from": "revision",
    "to": "revision",
    "on_update": "NO ACTION",
    "on_delete": "CASCADE",
    "match": "NONE"
  }
]
```

### Chaves, restrições e índices de product_listings

- **sqlite_autoindex_product_listings_1**: `Índice automático da chave declarada no DDL.`

## main.product_revisions

Revisões locais do catálogo de produtos. Staging só substitui a revisão ativa quando o snapshot está completo.

Responsável: **PDT Display** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/pdt-display/src/content/database.documentation.json).

A revisão STAGING substitui a ACTIVE em uma transação SQLite, após a conferência das imagens exigidas. O commit remove as listagens e itens anteriores por cascata. Uma falha na promoção reverte a retirada da ACTIVE.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| revision | TEXT | não | — | sim | INTERNAL | Identificador do snapshot de produtos recebido no manifesto, separado da revisão numérica da programação. | Não aceita NULL. |
| status | TEXT | não | — | — | INTERNAL | ACTIVE é o snapshot consultado para exibição. STAGING é a revisão candidata, com imagens possivelmente pendentes. Os índices únicos parciais limitam a uma linha de cada estado. | Não aceita NULL. |
| generated_at | TEXT | sim | — | — | INTERNAL | Instante de geração do snapshot na origem. | O manifesto não informou o instante de geração do snapshot de produtos. |
| created_at | TEXT | não | — | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| activated_at | TEXT | sim | — | — | INTERNAL | Instante de ativação da revisão completa no dispositivo. | A revisão ainda está em preparação e não foi promovida. |

### DDL de product_revisions

```sql
CREATE TABLE product_revisions (
            revision TEXT PRIMARY KEY NOT NULL,
            status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'STAGING')),
            generated_at TEXT,
            created_at TEXT NOT NULL,
            activated_at TEXT
          )
```

### Chaves, restrições e índices de product_revisions

- **product_revision_active_unique**: `CREATE UNIQUE INDEX product_revision_active_unique<br>            ON product_revisions(status) WHERE status = 'ACTIVE'`
- **product_revision_staging_unique**: `CREATE UNIQUE INDEX product_revision_staging_unique<br>            ON product_revisions(status) WHERE status = 'STAGING'`
- **sqlite_autoindex_product_revisions_1**: `Índice automático da chave declarada no DDL.`

## main.product_sync_diagnostics

Estado singleton da sincronização de produtos: revisão pretendida, pendências e último erro.

Responsável: **PDT Display** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/pdt-display/src/content/database.documentation.json).

Criado pelo inicializador de produtos da TV. Snapshots são preparados em staging e ativados após validação; revisão anterior e arquivos órfãos seguem a limpeza do cache.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| singleton | INTEGER | não | — | sim | INTERNAL | Chave fixa que limita a tabela a uma única fotografia de diagnóstico. | Não aceita NULL. |
| configured_revision | TEXT | sim | — | — | INTERNAL | Revisão de produtos solicitada pelo manifesto. Pode divergir da ACTIVE enquanto há trabalho pendente ou falha. | Nenhuma revisão solicitada registrada desde a criação ou limpeza do cache. |
| pending_image_downloads | INTEGER | não | 0 | — | INTERNAL | Quantidade de imagens ainda pendentes de download/validação. | Não aceita NULL. |
| pending_image_bytes | INTEGER | não | 0 | — | INTERNAL | Quantidade de bytes esperada para as imagens pendentes. | Não aceita NULL. |
| last_successful_sync_at | TEXT | sim | — | — | INTERNAL | Instante da última sincronização de produtos concluída com sucesso. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| last_error_code | TEXT | sim | — | — | INTERNAL | Código estável da última falha conhecida. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| last_error_message | TEXT | sim | — | — | INTERNAL | Mensagem da última falha conhecida; revisar dados operacionais antes de compartilhar. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| last_error_at | TEXT | sim | — | — | INTERNAL | Instante da última falha conhecida. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |

### DDL de product_sync_diagnostics

```sql
CREATE TABLE product_sync_diagnostics (
            singleton INTEGER PRIMARY KEY NOT NULL CHECK (singleton = 1),
            configured_revision TEXT,
            pending_image_downloads INTEGER NOT NULL DEFAULT 0,
            pending_image_bytes INTEGER NOT NULL DEFAULT 0,
            last_successful_sync_at TEXT,
            last_error_code TEXT,
            last_error_message TEXT,
            last_error_at TEXT
          )
```
