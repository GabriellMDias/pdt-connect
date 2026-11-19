# Banco: display

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

- [public.Display](#publicdisplay)
- [public.DisplayDevice](#publicdisplaydevice)
- [public.DisplayMedia](#publicdisplaymedia)
- [public.DisplayMediaPlaylist](#publicdisplaymediaplaylist)
- [public.DisplayMediaPlaylistAssignment](#publicdisplaymediaplaylistassignment)
- [public.DisplayMediaPlaylistItem](#publicdisplaymediaplaylistitem)
- [public.DisplayProductImageCache](#publicdisplayproductimagecache)
- [public.DisplayProductListing](#publicdisplayproductlisting)
- [public.DisplayProductListingAssignment](#publicdisplayproductlistingassignment)
- [public.DisplayProductListingItem](#publicdisplayproductlistingitem)
- [public.DisplayTelemetry](#publicdisplaytelemetry)

## public.Display

Configuração lógica da TV: loja, localidade, tema, orientação, intervalos e revisões de conteúdo.

Responsável: **API e PDT Display** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/display.json).

Mantido pela administração de Display e pelos protocolos do dispositivo. Telemetria reflete a última observação; arquivos e referências devem seguir o serviço de armazenamento.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| name | text | não | — | — | INTERNAL | Nome de apresentação do registro. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| locationState | character(2) | sim | — | — | INTERNAL | UF da localidade utilizada pela TV. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| locationCityCode | integer | sim | — | — | INTERNAL | Código do município usado na configuração da localidade. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| locationCityName | text | sim | — | — | INTERNAL | Nome do município usado na configuração da localidade. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| listTransitionSeconds | integer | não | 15 | — | INTERNAL | Intervalo de transição da listagem em segundos. | Não aceita NULL. |
| promoTransitionSeconds | integer | não | 10 | — | INTERNAL | Intervalo de transição de promoções em segundos. | Não aceita NULL. |
| theme | "DisplayTheme" | não | 'DEFAULT'::"DisplayTheme" | — | INTERNAL | Tema visual selecionado para a TV. | Não aceita NULL. |
| footerText | text | sim | — | — | INTERNAL | Texto configurado para o rodapé da TV. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| verticalLayout | boolean | não | false | — | INTERNAL | Ativa a composição vertical da tela. | Não aceita NULL. |
| showLogo | boolean | não | true | — | INTERNAL | Controla a apresentação da marca na TV. | Não aceita NULL. |
| promotionalOnly | boolean | não | false | — | INTERNAL | Limita a apresentação ao conteúdo promocional conforme configuração. | Não aceita NULL. |
| showNews | boolean | não | false | — | INTERNAL | Habilita a apresentação de notícias. | Não aceita NULL. |
| configurationRevision | integer | não | 1 | — | INTERNAL | Revisão da configuração usada para detectar mudanças no dispositivo. | Não aceita NULL. |
| storeId | integer | sim | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| timeZone | text | sim | — | — | INTERNAL | Fuso horário usado para interpretar a agenda ou exibição, conforme contrato do domínio. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| contentRevision | integer | não | 1 | — | INTERNAL | Revisão do conteúdo de mídia publicada para o Display. | Não aceita NULL. |

### Chaves, restrições e índices de Display

- **Display_configurationRevision_check**: `CHECK (("configurationRevision" > 0))`
- **Display_createdAt_idx**: `CREATE INDEX "Display_createdAt_idx" ON public."Display" USING btree ("createdAt")`
- **Display_listTransitionSeconds_check**: `CHECK (("listTransitionSeconds" > 0))`
- **Display_locationState_locationCityCode_idx**: `CREATE INDEX "Display_locationState_locationCityCode_idx" ON public."Display" USING btree ("locationState", "locationCityCode")`
- **Display_location_check**: `CHECK (((("locationState" IS NULL) AND ("locationCityCode" IS NULL) AND ("locationCityName" IS NULL)) OR (("locationState" IS NOT NULL) AND ("locationCityCode" IS NOT NULL) AND ("locationCityName" IS NOT NULL))))`
- **Display_pkey**: `CREATE UNIQUE INDEX "Display_pkey" ON public."Display" USING btree (id)`
- **Display_pkey**: `PRIMARY KEY (id)`
- **Display_promoTransitionSeconds_check**: `CHECK (("promoTransitionSeconds" > 0))`
- **Display_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **Display_storeId_idx**: `CREATE INDEX "Display_storeId_idx" ON public."Display" USING btree ("storeId")`

## public.DisplayDevice

Instalação física da TV, pareamento temporário, credencial e histórico de vínculo ao Display lógico.

Responsável: **API e PDT Display** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/display.json).

Mantido pela administração de Display e pelos protocolos do dispositivo. Telemetria reflete a última observação; arquivos e referências devem seguir o serviço de armazenamento.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| deviceIdentifier | uuid | não | — | — | INTERNAL | Identificador estável da instalação física da TV. | Não aceita NULL. |
| status | "DisplayLinkStatus" | não | 'PENDING'::"DisplayLinkStatus" | — | INTERNAL | Estado do registro no fluxo do domínio; valores e restrições físicas são listados abaixo. | Não aceita NULL. |
| pairingCodeHash | text | sim | — | — | RESTRICTED | Hash do código temporário apresentado no pareamento. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| pairingCodeExpiresAt | timestamp(3) without time zone | sim | — | — | RESTRICTED | Prazo de validade do código de pareamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| pairingSecretHash | text | sim | — | — | RESTRICTED | Hash do segredo da sessão de pareamento. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| pairingSessionExpiresAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Prazo de validade da sessão de pareamento. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| credentialHash | text | sim | — | — | RESTRICTED | Hash da credencial do dispositivo vinculada à API. | Valor opcional não informado ou ainda não obtido pela origem; ausência não equivale a zero, falso ou texto vazio. |
| credentialVersion | integer | não | 1 | — | RESTRICTED | Versão da credencial usada para invalidar autorizações antigas. | Não aceita NULL. |
| credentialIssuedAt | timestamp(3) without time zone | sim | — | — | RESTRICTED | Instante de emissão da credencial do dispositivo. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| displayId | uuid | sim | — | — | INTERNAL | Display lógico ao qual o dispositivo ou conteúdo está associado. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |
| linkedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante do vínculo/desvínculo da instalação física ao Display lógico. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| lastSeenAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante do último contato reconhecido do dispositivo. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| linkedByUserId | integer | sim | — | — | INTERNAL | Usuário que confirmou o vínculo/desvínculo da TV. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |
| unlinkedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante do vínculo/desvínculo da instalação física ao Display lógico. | A ação indicada por este campo ainda não ocorreu ou não foi registrada. |
| unlinkedByUserId | integer | sim | — | — | INTERNAL | Usuário que confirmou o vínculo/desvínculo da TV. | Sem ocorrência ou vínculo registrado para este campo no estado atual do fluxo; consultar o serviço do domínio antes de atribuir outro significado. |

### Chaves, restrições e índices de DisplayDevice

- **DisplayDevice_credentialHash_key**: `CREATE UNIQUE INDEX "DisplayDevice_credentialHash_key" ON public."DisplayDevice" USING btree ("credentialHash")`
- **DisplayDevice_deviceIdentifier_key**: `CREATE UNIQUE INDEX "DisplayDevice_deviceIdentifier_key" ON public."DisplayDevice" USING btree ("deviceIdentifier")`
- **DisplayDevice_displayId_fkey**: `FOREIGN KEY ("displayId") REFERENCES "Display"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **DisplayDevice_displayId_key**: `CREATE UNIQUE INDEX "DisplayDevice_displayId_key" ON public."DisplayDevice" USING btree ("displayId")`
- **DisplayDevice_lastSeenAt_idx**: `CREATE INDEX "DisplayDevice_lastSeenAt_idx" ON public."DisplayDevice" USING btree ("lastSeenAt")`
- **DisplayDevice_linkedByUserId_fkey**: `FOREIGN KEY ("linkedByUserId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`
- **DisplayDevice_pairingCodeHash_key**: `CREATE UNIQUE INDEX "DisplayDevice_pairingCodeHash_key" ON public."DisplayDevice" USING btree ("pairingCodeHash")`
- **DisplayDevice_pkey**: `CREATE UNIQUE INDEX "DisplayDevice_pkey" ON public."DisplayDevice" USING btree (id)`
- **DisplayDevice_pkey**: `PRIMARY KEY (id)`
- **DisplayDevice_status_createdAt_idx**: `CREATE INDEX "DisplayDevice_status_createdAt_idx" ON public."DisplayDevice" USING btree (status, "createdAt")`
- **DisplayDevice_unlinkedByUserId_fkey**: `FOREIGN KEY ("unlinkedByUserId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL`

## public.DisplayMedia

Metadados dos arquivos de imagem/vídeo persistidos no armazenamento central. A tabela não contém os bytes.

Responsável: **API de Display e Web de Configurações** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/display.json).

O upload grava o objeto no armazenamento e cria ou reaproveita a linha pelo SHA-256. Remover itens ou playlists preserva a linha e o arquivo.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| originalName | text | não | — | — | INTERNAL | Nome sanitizado do primeiro upload registrado para o hash, apresentado na prévia do catálogo. | Não aceita NULL. |
| type | "DisplayMediaType" | não | — | — | INTERNAL | Discriminador do tipo do recurso no respectivo domínio. | Não aceita NULL. |
| mimeType | text | não | — | — | INTERNAL | Tipo MIME do arquivo ou artefato. | Não aceita NULL. |
| sizeBytes | bigint | não | — | — | INTERNAL | Tamanho positivo medido no arquivo de upload. O catálogo serializa a contagem como texto decimal. | Não aceita NULL. |
| sha256 | character(64) | não | — | — | INTERNAL | SHA-256 dos bytes. Identifica a mídia na deduplicação do upload e compõe a chave do objeto. | Não aceita NULL. |
| storageKey | text | não | — | — | INTERNAL | Caminho relativo/chave do arquivo na raiz administrada; nunca contém os bytes do arquivo. | Não aceita NULL. |
| widthPixels | integer | sim | — | — | INTERNAL | Dimensão da mídia em pixels. | Largura não aferida. O upload atual valida assinatura inicial e não extrai dimensões. |
| heightPixels | integer | sim | — | — | INTERNAL | Dimensão da mídia em pixels. | Altura não aferida. O upload atual valida assinatura inicial e não extrai dimensões. |
| durationSeconds | double precision | sim | — | — | INTERNAL | Duração da mídia em segundos, quando informada. | Duração não aferida ou não aplicável. O upload atual não mede duração. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |

### Chaves, restrições e índices de DisplayMedia

- **DisplayMedia_dimensions_check**: `CHECK (((("widthPixels" IS NULL) OR ("widthPixels" > 0)) AND (("heightPixels" IS NULL) OR ("heightPixels" > 0)) AND (("durationSeconds" IS NULL) OR ("durationSeconds" > (0)::double precision))))`
- **DisplayMedia_pkey**: `CREATE UNIQUE INDEX "DisplayMedia_pkey" ON public."DisplayMedia" USING btree (id)`
- **DisplayMedia_pkey**: `PRIMARY KEY (id)`
- **DisplayMedia_sha256_check**: `CHECK ((sha256 ~ '^[0-9a-f]{64}$'::text))`
- **DisplayMedia_sha256_key**: `CREATE UNIQUE INDEX "DisplayMedia_sha256_key" ON public."DisplayMedia" USING btree (sha256)`
- **DisplayMedia_sizeBytes_check**: `CHECK (("sizeBytes" > 0))`
- **DisplayMedia_storageKey_key**: `CREATE UNIQUE INDEX "DisplayMedia_storageKey_key" ON public."DisplayMedia" USING btree ("storageKey")`
- **DisplayMedia_type_createdAt_idx**: `CREATE INDEX "DisplayMedia_type_createdAt_idx" ON public."DisplayMedia" USING btree (type, "createdAt")`

## public.DisplayMediaPlaylist

Playlist de mídia com título e duração padrão para imagens.

Responsável: **API de Display e Web de Configurações** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/display.json).

Criada vazia. Edições de metadados e itens incrementam a revisão de conteúdo dos Displays associados. A exclusão exige ausência de vínculos e remove os itens, preservando as mídias.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| title | text | não | — | — | INTERNAL | Título apresentado no recurso, mensagem ou componente. | Não aceita NULL. |
| defaultDisplaySeconds | integer | não | 10 | — | INTERNAL | Duração padrão de apresentação de imagem da playlist, em segundos. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de DisplayMediaPlaylist

- **DisplayMediaPlaylist_defaultDisplaySeconds_check**: `CHECK ((("defaultDisplaySeconds" >= 1) AND ("defaultDisplaySeconds" <= 86400)))`
- **DisplayMediaPlaylist_pkey**: `CREATE UNIQUE INDEX "DisplayMediaPlaylist_pkey" ON public."DisplayMediaPlaylist" USING btree (id)`
- **DisplayMediaPlaylist_pkey**: `PRIMARY KEY (id)`
- **DisplayMediaPlaylist_title_check**: `CHECK ((length(btrim(title)) > 0))`
- **DisplayMediaPlaylist_updatedAt_idx**: `CREATE INDEX "DisplayMediaPlaylist_updatedAt_idx" ON public."DisplayMediaPlaylist" USING btree ("updatedAt")`

## public.DisplayMediaPlaylistAssignment

Atribuição de playlist a Display, com ordem, ativação e agenda no horário local configurado.

Responsável: **API de Display e Web de Configurações** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/display.json).

Vínculo criado pela administração para um Display lógico. Criação, edição, ativação, ordenação e remoção incrementam as duas revisões na transação. Desvincular preserva a playlist e suas mídias.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| displayId | uuid | não | — | — | INTERNAL | Display lógico ao qual o dispositivo ou conteúdo está associado. | Não aceita NULL. |
| playlistId | uuid | não | — | — | INTERNAL | Playlist de mídia associada ao item ou atribuição. | Não aceita NULL. |
| position | integer | não | — | — | INTERNAL | Posição não negativa e única por Display. A criação acrescenta ao fim. Reordenar e desvincular compactam as posições a partir de zero. | Não aceita NULL. |
| active | boolean | não | true | — | INTERNAL | Habilita o vínculo para consumo pela TV, sujeito ao agendamento. A listagem administrativa inclui vínculos inativos. | Não aceita NULL. |
| scheduleType | "DisplayPlaylistScheduleType" | não | — | — | INTERNAL | Modalidade do agendamento; as configurações dependem do tipo escolhido. | Não aceita NULL. |
| specificStartLocal | character varying(16) | sim | — | — | INTERNAL | Início inclusivo do período específico, no formato YYYY-MM-DDTHH:mm e no fuso do Display. | O vínculo usa agenda recorrente, sem início específico. |
| specificEndLocal | character varying(16) | sim | — | — | INTERNAL | Fim exclusivo do período específico, no formato YYYY-MM-DDTHH:mm e no fuso do Display. | O vínculo usa agenda recorrente, sem fim específico. |
| weekdays | integer[] | não | ARRAY[]::integer[] | — | INTERNAL | Dias ISO de 1 (segunda-feira) a 7 (domingo). A API ordena os dias sem duplicatas. Período específico usa array vazio. | Não aceita NULL. |
| dailyStartTime | character(5) | sim | — | — | INTERNAL | Início local da janela recorrente, em HH:mm. | Recorrência sem janela diária ou período específico. O fim também é nulo. |
| dailyEndTime | character(5) | sim | — | — | INTERNAL | Fim local exclusivo da janela, em HH:mm. Se anterior ao início, a janela cruza a meia-noite. | Recorrência sem janela diária ou período específico. O início também é nulo. |
| validFromLocalDate | character(10) | sim | — | — | INTERNAL | Primeira data local inclusiva da recorrência com vigência, em YYYY-MM-DD. | Recorrência sem vigência ou período específico. |
| validUntilLocalDate | character(10) | sim | — | — | INTERNAL | Última data local inclusiva da recorrência com vigência, considerando o início da ocorrência. | Recorrência sem vigência ou período específico. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de DisplayMediaPlaylistAssignment

- **DisplayMediaPlaylistAssignment_displayId_active_idx**: `CREATE INDEX "DisplayMediaPlaylistAssignment_displayId_active_idx" ON public."DisplayMediaPlaylistAssignment" USING btree ("displayId", active)`
- **DisplayMediaPlaylistAssignment_displayId_fkey**: `FOREIGN KEY ("displayId") REFERENCES "Display"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **DisplayMediaPlaylistAssignment_displayId_playlistId_key**: `CREATE UNIQUE INDEX "DisplayMediaPlaylistAssignment_displayId_playlistId_key" ON public."DisplayMediaPlaylistAssignment" USING btree ("displayId", "playlistId")`
- **DisplayMediaPlaylistAssignment_displayId_position_key**: `CREATE UNIQUE INDEX "DisplayMediaPlaylistAssignment_displayId_position_key" ON public."DisplayMediaPlaylistAssignment" USING btree ("displayId", "position")`
- **DisplayMediaPlaylistAssignment_pkey**: `CREATE UNIQUE INDEX "DisplayMediaPlaylistAssignment_pkey" ON public."DisplayMediaPlaylistAssignment" USING btree (id)`
- **DisplayMediaPlaylistAssignment_pkey**: `PRIMARY KEY (id)`
- **DisplayMediaPlaylistAssignment_playlistId_fkey**: `FOREIGN KEY ("playlistId") REFERENCES "DisplayMediaPlaylist"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **DisplayMediaPlaylistAssignment_playlistId_idx**: `CREATE INDEX "DisplayMediaPlaylistAssignment_playlistId_idx" ON public."DisplayMediaPlaylistAssignment" USING btree ("playlistId")`
- **DisplayMediaPlaylistAssignment_position_check**: `CHECK (("position" >= 0))`
- **DisplayMediaPlaylistAssignment_schedule_check**: `CHECK (((("scheduleType" = 'SPECIFIC_PERIOD'::"DisplayPlaylistScheduleType") AND ("specificStartLocal" IS NOT NULL) AND ("specificEndLocal" IS NOT NULL) AND (("specificEndLocal")::text > ("specificStartLocal")::text) AND (cardinality(weekdays) = 0) AND ("dailyStartTime" IS NULL) AND ("dailyEndTime" IS NULL) AND ("validFromLocalDate" IS NULL) AND ("validUntilLocalDate" IS NULL)) OR (("scheduleType" = 'WEEKLY'::"DisplayPlaylistScheduleType") AND ("specificStartLocal" IS NULL) AND ("specificEndLocal" IS NULL) AND ((cardinality(weekdays) >= 1) AND (cardinality(weekdays) <= 7)) AND ((("dailyStartTime" IS NULL) AND ("dailyEndTime" IS NULL)) OR (("dailyStartTime" IS NOT NULL) AND ("dailyEndTime" IS NOT NULL) AND ("dailyStartTime" <> "dailyEndTime"))) AND ("validFromLocalDate" IS NULL) AND ("validUntilLocalDate" IS NULL)) OR (("scheduleType" = 'WEEKLY_WITH_DATE_RANGE'::"DisplayPlaylistScheduleType") AND ("specificStartLocal" IS NULL) AND ("specificEndLocal" IS NULL) AND ((cardinality(weekdays) >= 1) AND (cardinality(weekdays) <= 7)) AND ((("dailyStartTime" IS NULL) AND ("dailyEndTime" IS NULL)) OR (("dailyStartTime" IS NOT NULL) AND ("dailyEndTime" IS NOT NULL) AND ("dailyStartTime" <> "dailyEndTime"))) AND ("validFromLocalDate" IS NOT NULL) AND ("validUntilLocalDate" IS NOT NULL) AND ("validUntilLocalDate" >= "validFromLocalDate"))))`
- **DisplayMediaPlaylistAssignment_weekdays_check**: `CHECK ((weekdays <@ ARRAY[1, 2, 3, 4, 5, 6, 7]))`

## public.DisplayMediaPlaylistItem

Mídia e posição ordenada dentro de uma playlist.

Responsável: **API de Display e Web de Configurações** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/display.json).

Acrescentado ao fim da playlist. Pode repetir uma mídia já presente. A remoção de item ou da playlist preserva a mídia.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| playlistId | uuid | não | — | — | INTERNAL | Playlist de mídia associada ao item ou atribuição. | Não aceita NULL. |
| mediaId | uuid | não | — | — | INTERNAL | Arquivo de mídia associado ao item da playlist. | Não aceita NULL. |
| position | integer | não | — | — | INTERNAL | Posição única na playlist. Reordenar e remover usam valores negativos durante a transação, depois compactam a ordem desde zero. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |

### Chaves, restrições e índices de DisplayMediaPlaylistItem

- **DisplayMediaPlaylistItem_mediaId_fkey**: `FOREIGN KEY ("mediaId") REFERENCES "DisplayMedia"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **DisplayMediaPlaylistItem_mediaId_idx**: `CREATE INDEX "DisplayMediaPlaylistItem_mediaId_idx" ON public."DisplayMediaPlaylistItem" USING btree ("mediaId")`
- **DisplayMediaPlaylistItem_pkey**: `CREATE UNIQUE INDEX "DisplayMediaPlaylistItem_pkey" ON public."DisplayMediaPlaylistItem" USING btree (id)`
- **DisplayMediaPlaylistItem_pkey**: `PRIMARY KEY (id)`
- **DisplayMediaPlaylistItem_playlistId_fkey**: `FOREIGN KEY ("playlistId") REFERENCES "DisplayMediaPlaylist"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **DisplayMediaPlaylistItem_playlistId_position_key**: `CREATE UNIQUE INDEX "DisplayMediaPlaylistItem_playlistId_position_key" ON public."DisplayMediaPlaylistItem" USING btree ("playlistId", "position")`

## public.DisplayProductImageCache

Cache de imagem por loja/produto/EAN, hash de conteúdo e caminho no armazenamento central.

Responsável: **API e PDT Display** · Classificação: **RESTRICTED** · [Metadados canônicos](../../../apps/api/prisma/documentation/display.json).

Mantido pela administração de Display e pelos protocolos do dispositivo. Telemetria reflete a última observação; arquivos e referências devem seguir o serviço de armazenamento.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| storeId | integer | não | — | — | INTERNAL | Loja do contexto operacional ou da autorização; não implica acesso a outras lojas. | Não aceita NULL. |
| productId | integer | não | — | — | INTERNAL | Código do produto na origem ERP, mantido no contexto da loja. | Não aceita NULL. |
| ean | character varying(32) | não | — | — | INTERNAL | Código de barras do produto, preservado como texto quando o contrato permite zeros à esquerda. | Não aceita NULL. |
| imageHash | character varying(128) | não | — | — | RESTRICTED | Hash de conteúdo usado para identificar e deduplicar a imagem. | Não aceita NULL. |
| storageKey | text | não | — | — | INTERNAL | Caminho relativo/chave do arquivo na raiz administrada; nunca contém os bytes do arquivo. | Não aceita NULL. |
| mimeType | character varying(100) | não | — | — | INTERNAL | Tipo MIME do arquivo ou artefato. | Não aceita NULL. |
| sizeBytes | bigint | não | — | — | INTERNAL | Tamanho do arquivo em bytes. | Não aceita NULL. |
| obtainedAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante em que a imagem foi obtida da origem. | Não aceita NULL. |
| lastVerifiedAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante da última verificação do arquivo de imagem no cache. | Não aceita NULL. |

### Chaves, restrições e índices de DisplayProductImageCache

- **DisplayProductImageCache_ean_check**: `CHECK ((length(btrim((ean)::text)) > 0))`
- **DisplayProductImageCache_imageHash_check**: `CHECK ((("imageHash")::text ~ '^[a-f0-9]{32,128}$'::text))`
- **DisplayProductImageCache_imageHash_idx**: `CREATE INDEX "DisplayProductImageCache_imageHash_idx" ON public."DisplayProductImageCache" USING btree ("imageHash")`
- **DisplayProductImageCache_lastVerifiedAt_idx**: `CREATE INDEX "DisplayProductImageCache_lastVerifiedAt_idx" ON public."DisplayProductImageCache" USING btree ("lastVerifiedAt")`
- **DisplayProductImageCache_pkey**: `CREATE UNIQUE INDEX "DisplayProductImageCache_pkey" ON public."DisplayProductImageCache" USING btree (id)`
- **DisplayProductImageCache_pkey**: `PRIMARY KEY (id)`
- **DisplayProductImageCache_productId_check**: `CHECK (("productId" > 0))`
- **DisplayProductImageCache_sizeBytes_check**: `CHECK (("sizeBytes" > 0))`
- **DisplayProductImageCache_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **DisplayProductImageCache_storeId_productId_key**: `CREATE UNIQUE INDEX "DisplayProductImageCache_storeId_productId_key" ON public."DisplayProductImageCache" USING btree ("storeId", "productId")`

## public.DisplayProductListing

Cadastro local de uma lista de produtos no contexto de uma loja do PDT e do VRMaster.

Responsável: **API de Display e Web de Configurações** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/display.json).

Criado e editado na administração de Display. A troca de loja com itens exige confirmação e remove a seleção na mesma transação. A exclusão exige ausência de vínculos com telas e apaga os itens em cascata.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| storeId | integer | não | — | — | INTERNAL | Loja do cadastro PDT usada para buscar preços, produtos ativos e imagens no contexto da lista. | Não aceita NULL. |
| description | text | não | — | — | INTERNAL | Nome da lista informado na administração e usado na busca por trecho. | Não aceita NULL. |
| status | "DisplayProductListingStatus" | não | 'ACTIVE'::"DisplayProductListingStatus" | — | INTERNAL | Situação do catálogo. O snapshot de produtos da TV exige lista ativa e vínculo ativo. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de DisplayProductListing

- **DisplayProductListing_description_check**: `CHECK ((length(btrim(description)) > 0))`
- **DisplayProductListing_pkey**: `CREATE UNIQUE INDEX "DisplayProductListing_pkey" ON public."DisplayProductListing" USING btree (id)`
- **DisplayProductListing_pkey**: `PRIMARY KEY (id)`
- **DisplayProductListing_storeId_fkey**: `FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **DisplayProductListing_storeId_status_idx**: `CREATE INDEX "DisplayProductListing_storeId_status_idx" ON public."DisplayProductListing" USING btree ("storeId", status)`
- **DisplayProductListing_updatedAt_idx**: `CREATE INDEX "DisplayProductListing_updatedAt_idx" ON public."DisplayProductListing" USING btree ("updatedAt")`

## public.DisplayProductListingAssignment

Atribuição ordenada de uma listagem de produtos a um Display.

Responsável: **API de Display e Web de Configurações** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/display.json).

A administração cria vínculos para listas ativas e mantém sua ordem por Display. Desvincular preserva a lista e seus itens. O snapshot de produtos reflete os vínculos elegíveis em revisão própria.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| id | uuid | não | — | sim | INTERNAL | Identificador do registro; consulte a chave e as relações físicas abaixo para seu escopo. | Não aceita NULL. |
| displayId | uuid | não | — | — | INTERNAL | Display lógico ao qual o dispositivo ou conteúdo está associado. | Não aceita NULL. |
| listingId | uuid | não | — | — | INTERNAL | Lista vinculada à tela. Pode pertencer a outra loja e aparecer em outros Displays. | Não aceita NULL. |
| position | integer | não | — | — | INTERNAL | Posição única por Display. Reordenar e remover usam posições negativas na transação e depois compactam a partir de zero. | Não aceita NULL. |
| active | boolean | não | true | — | INTERNAL | Atividade do vínculo, independente da situação da lista. O snapshot considera somente vínculos ativos cujas listas também estão ativas. | Não aceita NULL. |
| createdAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de criação do registro. | Não aceita NULL. |
| updatedAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante da última atualização do registro. | Não aceita NULL. |

### Chaves, restrições e índices de DisplayProductListingAssignment

- **DisplayProductListingAssignment_displayId_active_idx**: `CREATE INDEX "DisplayProductListingAssignment_displayId_active_idx" ON public."DisplayProductListingAssignment" USING btree ("displayId", active)`
- **DisplayProductListingAssignment_displayId_fkey**: `FOREIGN KEY ("displayId") REFERENCES "Display"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **DisplayProductListingAssignment_displayId_listingId_key**: `CREATE UNIQUE INDEX "DisplayProductListingAssignment_displayId_listingId_key" ON public."DisplayProductListingAssignment" USING btree ("displayId", "listingId")`
- **DisplayProductListingAssignment_displayId_position_key**: `CREATE UNIQUE INDEX "DisplayProductListingAssignment_displayId_position_key" ON public."DisplayProductListingAssignment" USING btree ("displayId", "position")`
- **DisplayProductListingAssignment_listingId_fkey**: `FOREIGN KEY ("listingId") REFERENCES "DisplayProductListing"(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- **DisplayProductListingAssignment_listingId_idx**: `CREATE INDEX "DisplayProductListingAssignment_listingId_idx" ON public."DisplayProductListingAssignment" USING btree ("listingId")`
- **DisplayProductListingAssignment_pkey**: `CREATE UNIQUE INDEX "DisplayProductListingAssignment_pkey" ON public."DisplayProductListingAssignment" USING btree (id)`
- **DisplayProductListingAssignment_pkey**: `PRIMARY KEY (id)`

## public.DisplayProductListingItem

Seleção local de um produto do VRMaster e seu destaque dentro de uma lista. A chave composta impede duplicações.

Responsável: **API de Display e Web de Configurações** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/display.json).

A administração inclui produtos ativos na loja. O item permanece selecionado se ficar indisponível no ERP. A remoção direta, a troca de loja confirmada e a exclusão da lista apagam a seleção.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| listingId | uuid | não | — | sim | INTERNAL | Lista que contém o item e determina a loja consultada no VRMaster. | Não aceita NULL. |
| productId | integer | não | — | sim | INTERNAL | Código do produto no VRMaster. A referência entre bancos é lógica, sem chave estrangeira. | Não aceita NULL. |
| highlight | boolean | não | false | — | INTERNAL | Preferência de destaque na lista. Ativar exige imagem disponível no momento da edição. | Não aceita NULL. |

### Chaves, restrições e índices de DisplayProductListingItem

- **DisplayProductListingItem_listingId_fkey**: `FOREIGN KEY ("listingId") REFERENCES "DisplayProductListing"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **DisplayProductListingItem_pkey**: `CREATE UNIQUE INDEX "DisplayProductListingItem_pkey" ON public."DisplayProductListingItem" USING btree ("listingId", "productId")`
- **DisplayProductListingItem_pkey**: `PRIMARY KEY ("listingId", "productId")`
- **DisplayProductListingItem_productId_check**: `CHECK (("productId" > 0))`
- **DisplayProductListingItem_productId_idx**: `CREATE INDEX "DisplayProductListingItem_productId_idx" ON public."DisplayProductListingItem" USING btree ("productId")`

## public.DisplayTelemetry

Última fotografia operacional recebida da TV: reprodução, cache, clima, atualização, armazenamento e erros. Não é série histórica.

Responsável: **API e PDT Display** · Classificação: **INTERNAL** · [Metadados canônicos](../../../apps/api/prisma/documentation/display.json).

Mantido pela administração de Display e pelos protocolos do dispositivo. Telemetria reflete a última observação; arquivos e referências devem seguir o serviço de armazenamento.

| Coluna | Tipo físico | Nulo | Default físico | PK | Classificação | Significado | Ausência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| deviceId | uuid | não | — | sim | INTERNAL | Dispositivo relacionado; a representação depende do contrato e da chave da tabela de destino. | Não aceita NULL. |
| receivedAt | timestamp(3) without time zone | não | CURRENT_TIMESTAMP | — | INTERNAL | Instante de recebimento da fotografia de telemetria na API. | Não aceita NULL. |
| lastHeartbeatAt | timestamp(3) without time zone | não | — | — | INTERNAL | Instante do último heartbeat aceito para o dispositivo. | Não aceita NULL. |
| lastConfigurationSyncAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da última sincronização de configuração informada pela TV. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| manufacturer | text | sim | — | — | INTERNAL | Fabricante informado pelo dispositivo Android. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| model | text | sim | — | — | INTERNAL | Modelo do equipamento informado pelo dispositivo. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| androidVersion | text | sim | — | — | INTERNAL | Versão do Android instalada no equipamento. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| appVersion | text | sim | — | — | INTERNAL | Versão semântica informada pelo aplicativo instalado. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| appBuild | text | sim | — | — | INTERNAL | versionCode Android informado pela TV. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| screenWidthPixels | integer | sim | — | — | INTERNAL | Dimensão física da tela em pixels informada pelo dispositivo. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| screenHeightPixels | integer | sim | — | — | INTERNAL | Dimensão física da tela em pixels informada pelo dispositivo. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| screenResolution | text | sim | — | — | INTERNAL | Descrição da resolução de tela informada pelo dispositivo. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| screenOrientation | "DisplayScreenOrientation" | não | 'UNKNOWN'::"DisplayScreenOrientation" | — | INTERNAL | Orientação da tela informada pelo dispositivo. | Não aceita NULL. |
| storageTotalBytes | bigint | sim | — | — | INTERNAL | Capacidade total/disponível/utilizada de armazenamento do equipamento em bytes, conforme a métrica indicada. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| storageAvailableBytes | bigint | sim | — | — | INTERNAL | Capacidade total/disponível/utilizada de armazenamento do equipamento em bytes, conforme a métrica indicada. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| storageUsedBytes | bigint | sim | — | — | INTERNAL | Capacidade total/disponível/utilizada de armazenamento do equipamento em bytes, conforme a métrica indicada. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| appStorageBytes | bigint | sim | — | — | INTERNAL | Espaço usado pela categoria indicada de arquivos da aplicação, em bytes. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| imagesStorageBytes | bigint | sim | — | — | INTERNAL | Espaço usado pela categoria indicada de arquivos da aplicação, em bytes. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| videosStorageBytes | bigint | sim | — | — | INTERNAL | Espaço usado pela categoria indicada de arquivos da aplicação, em bytes. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| temporaryStorageBytes | bigint | sim | — | — | INTERNAL | Espaço usado pela categoria indicada de arquivos da aplicação, em bytes. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| memoryTotalBytes | bigint | sim | — | — | INTERNAL | Memória total/disponível informada pelo Android, em bytes. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| memoryAvailableBytes | bigint | sim | — | — | INTERNAL | Memória total/disponível informada pelo Android, em bytes. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lowMemory | boolean | sim | — | — | INTERNAL | Sinal de pressão de memória recebido do sistema operacional. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastErrorCode | text | sim | — | — | INTERNAL | Código estável da última falha conhecida. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastErrorMessage | text | sim | — | — | INTERNAL | Mensagem da última falha conhecida; revisar dados operacionais antes de compartilhar. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastErrorAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da última falha conhecida. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| configuredContentRevision | integer | sim | — | — | INTERNAL | Revisão de mídia pretendida pela configuração da TV. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| activeContentRevision | integer | sim | — | — | INTERNAL | Revisão de mídia efetivamente ativa no dispositivo. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastContentSyncAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da última sincronização de conteúdo de mídia. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| assignedPlaylistCount | integer | sim | — | — | INTERNAL | Quantidade de playlists atribuídas pela configuração. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| localPlaylistCount | integer | sim | — | — | INTERNAL | Quantidade de playlists persistidas no dispositivo. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| activePlaylistIds | uuid[] | não | ARRAY[]::uuid[] | — | INTERNAL | IDs das playlists habilitadas pela agenda no momento da observação. | Não aceita NULL. |
| nextScheduleChangeAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Próxima mudança de janela de programação calculada no dispositivo. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| contentTimeZone | text | sim | — | — | INTERNAL | Fuso horário usado para avaliar a programação de mídia. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| deviceObservedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante local em que o dispositivo produziu a telemetria. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| serverClockOffsetMs | integer | sim | — | — | INTERNAL | Diferença estimada entre relógio do servidor e dispositivo, em milissegundos. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| pendingDownloadCount | integer | sim | — | — | INTERNAL | Quantidade de arquivos/bytes ainda pendentes no download de mídia, conforme a métrica indicada. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| pendingDownloadBytes | bigint | sim | — | — | INTERNAL | Quantidade de arquivos/bytes ainda pendentes no download de mídia, conforme a métrica indicada. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| insufficientStorage | boolean | sim | — | — | INTERNAL | Indica que o espaço disponível impede completar o conteúdo pretendido. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| storageAllocationError | text | sim | — | — | INTERNAL | Diagnóstico da falha ao reservar ou preparar espaço para conteúdo. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastDownloadErrorCode | text | sim | — | — | INTERNAL | Código/mensagem/instante da última falha de download de mídia, conforme o campo indicado. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastDownloadErrorMessage | text | sim | — | — | INTERNAL | Código/mensagem/instante da última falha de download de mídia, conforme o campo indicado. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastDownloadErrorAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Código/mensagem/instante da última falha de download de mídia, conforme o campo indicado. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| localImageCount | integer | sim | — | — | INTERNAL | Quantidade local de imagens/vídeos de mídia, conforme a métrica indicada. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| localVideoCount | integer | sim | — | — | INTERNAL | Quantidade local de imagens/vídeos de mídia, conforme a métrica indicada. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| localMediaBytes | bigint | sim | — | — | INTERNAL | Espaço ocupado pelo conteúdo de mídia local, em bytes. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| playerState | "DisplayPlayerState" | sim | — | — | INTERNAL | Estado operacional do player de mídia no instante observado. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| currentPlaylistId | uuid | sim | — | — | INTERNAL | Identidade/título da playlist atualmente em reprodução. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| currentPlaylistTitle | text | sim | — | — | INTERNAL | Identidade/título da playlist atualmente em reprodução. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| currentMediaId | uuid | sim | — | — | INTERNAL | Identidade/nome/tipo da mídia atualmente em reprodução. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| currentMediaName | text | sim | — | — | INTERNAL | Identidade/nome/tipo da mídia atualmente em reprodução. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| currentMediaType | "DisplayMediaType" | sim | — | — | INTERNAL | Identidade/nome/tipo da mídia atualmente em reprodução. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| currentItemStartedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante de início da reprodução do item corrente. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastPlayedPlaylistId | uuid | sim | — | — | INTERNAL | Identidade/título da última playlist reproduzida. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastPlayedPlaylistTitle | text | sim | — | — | INTERNAL | Identidade/título da última playlist reproduzida. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastPlayedMediaId | uuid | sim | — | — | INTERNAL | Identidade/nome/tipo da última mídia reproduzida. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastPlayedMediaName | text | sim | — | — | INTERNAL | Identidade/nome/tipo da última mídia reproduzida. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastPlayedMediaType | "DisplayMediaType" | sim | — | — | INTERNAL | Identidade/nome/tipo da última mídia reproduzida. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastPlayedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da última reprodução registrada. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastPlaybackErrorPlaylistId | uuid | sim | — | — | INTERNAL | Playlist/mídia associada à última falha de reprodução. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastPlaybackErrorMediaId | uuid | sim | — | — | INTERNAL | Playlist/mídia associada à última falha de reprodução. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastPlaybackErrorCode | text | sim | — | — | INTERNAL | Código/mensagem/instante da última falha do player, conforme o campo indicado. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastPlaybackErrorMessage | text | sim | — | — | INTERNAL | Código/mensagem/instante da última falha do player, conforme o campo indicado. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastPlaybackErrorAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Código/mensagem/instante da última falha do player, conforme o campo indicado. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| weatherLastSuccessAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da última consulta de clima concluída com sucesso. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| weatherAgeSeconds | integer | sim | — | — | INTERNAL | Idade do dado de clima em segundos no instante observado. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| weatherLocation | text | sim | — | — | INTERNAL | Localidade usada na consulta do clima. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| weatherState | "DisplayWeatherState" | sim | — | — | INTERNAL | Estado operacional da consulta/cache de clima. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| configuredProductsRevision | character(64) | sim | — | — | INTERNAL | Revisão de produtos pretendida pela configuração da TV. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| activeProductsRevision | character(64) | sim | — | — | INTERNAL | Revisão de produtos efetivamente ativa no cache local. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| localProductListingCount | integer | sim | — | — | INTERNAL | Quantidade local de listagens/produtos/imagens de produtos, conforme a métrica indicada. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| localProductCount | integer | sim | — | — | INTERNAL | Quantidade local de listagens/produtos/imagens de produtos, conforme a métrica indicada. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| localProductImageCount | integer | sim | — | — | INTERNAL | Quantidade local de listagens/produtos/imagens de produtos, conforme a métrica indicada. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| localProductImageBytes | bigint | sim | — | — | INTERNAL | Espaço ocupado por imagens de produtos no dispositivo, em bytes. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| pendingProductImageCount | integer | sim | — | — | INTERNAL | Quantidade de imagens/bytes pendentes na sincronização de produtos. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| pendingProductImageBytes | bigint | sim | — | — | INTERNAL | Quantidade de imagens/bytes pendentes na sincronização de produtos. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastProductSyncAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante da última sincronização de produtos informada pelo dispositivo. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastProductErrorCode | text | sim | — | — | INTERNAL | Código/mensagem/instante da última falha de sincronização de produtos. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastProductErrorMessage | text | sim | — | — | INTERNAL | Código/mensagem/instante da última falha de sincronização de produtos. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| lastProductErrorAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Código/mensagem/instante da última falha de sincronização de produtos. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| currentProductListingId | uuid | sim | — | — | INTERNAL | Identidade/título da listagem de produtos atualmente apresentada. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| currentProductListingTitle | text | sim | — | — | INTERNAL | Identidade/título da listagem de produtos atualmente apresentada. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| currentProductPage | integer | sim | — | — | INTERNAL | Número da página de produtos atualmente apresentada, conforme contrato do player. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| currentProductTotalPages | integer | sim | — | — | INTERNAL | Quantidade de páginas calculada para a listagem corrente. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| currentProductIds | integer[] | não | ARRAY[]::integer[] | — | INTERNAL | IDs dos produtos apresentados na página corrente. | Não aceita NULL. |
| currentHighlightProductId | integer | sim | — | — | INTERNAL | Produto destacado na página corrente. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| currentProductPageStartedAt | timestamp(3) without time zone | sim | — | — | INTERNAL | Instante em que começou a apresentação da página de produtos corrente. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| updateAvailable | boolean | sim | — | — | INTERNAL | Indica existência de atualização de APK reconhecida pelo dispositivo. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| availableAppVersion | text | sim | — | — | INTERNAL | Versão semântica/versionCode do artefato de atualização disponível. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| availableAppBuild | integer | sim | — | — | INTERNAL | Versão semântica/versionCode do artefato de atualização disponível. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| updaterState | "DisplayUpdaterState" | sim | — | — | INTERNAL | Estado do fluxo de atualização da APK no dispositivo. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |
| updaterLastError | text | sim | — | — | INTERNAL | Último diagnóstico do mecanismo de atualização da APK. | Métrica ainda não informada ou indisponível no dispositivo observado; ausência não equivale a zero, falso ou estado de sucesso. |

### Chaves, restrições e índices de DisplayTelemetry

- **DisplayTelemetry_content_counts_check**: `CHECK (((("configuredContentRevision" IS NULL) OR ("configuredContentRevision" >= 1)) AND (("activeContentRevision" IS NULL) OR ("activeContentRevision" >= 1)) AND (("assignedPlaylistCount" IS NULL) OR ("assignedPlaylistCount" >= 0)) AND (("localPlaylistCount" IS NULL) OR ("localPlaylistCount" >= 0)) AND (("pendingDownloadCount" IS NULL) OR ("pendingDownloadCount" >= 0)) AND (("pendingDownloadBytes" IS NULL) OR ("pendingDownloadBytes" >= 0)) AND (("localImageCount" IS NULL) OR ("localImageCount" >= 0)) AND (("localVideoCount" IS NULL) OR ("localVideoCount" >= 0)) AND (("localMediaBytes" IS NULL) OR ("localMediaBytes" >= 0))))`
- **DisplayTelemetry_deviceId_fkey**: `FOREIGN KEY ("deviceId") REFERENCES "DisplayDevice"(id) ON UPDATE CASCADE ON DELETE CASCADE`
- **DisplayTelemetry_lastHeartbeatAt_idx**: `CREATE INDEX "DisplayTelemetry_lastHeartbeatAt_idx" ON public."DisplayTelemetry" USING btree ("lastHeartbeatAt")`
- **DisplayTelemetry_pkey**: `CREATE UNIQUE INDEX "DisplayTelemetry_pkey" ON public."DisplayTelemetry" USING btree ("deviceId")`
- **DisplayTelemetry_pkey**: `PRIMARY KEY ("deviceId")`
