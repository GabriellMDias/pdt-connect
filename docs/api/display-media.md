# Catálogo de mídias e playlists do Display

O catálogo administra imagens, vídeos e playlists compartilhadas. O vínculo e o agendamento por tela ficam em outro contrato. A prévia do catálogo usa JWT de operador, enquanto a entrega para reprodução usa a credencial da TV. [OpenAPI](../references/api/display-media.openapi.json) · [Vínculos por Display](display-playlists.md) · [Conteúdo da TV](display-content.md)

## Operações

Os caminhos abaixo partem de `/api/display-media`. As concessões `display-media:consultar` e `display-media:gerenciar` são verificadas separadamente. Falta de identidade válida retorna `401`, e falta da concessão exigida retorna `403`.

| Método e caminho | Concessão | Resultado |
| --- | --- | --- |
| `POST /images`, `POST /videos` | Gerenciar | `201` com metadados da mídia |
| `GET /` | Consultar | `200` com página de mídias e filtro opcional por tipo |
| `GET /:id/content` | Consultar | Prévia binária com cache privado |
| `GET /playlists` | Consultar | `200` com página de resumos e contagem de itens |
| `POST /playlists` | Gerenciar | `201` com playlist vazia |
| `GET /playlists/:id` | Consultar | `200` com itens por posição e metadados das mídias |
| `PATCH /playlists/:id` | Gerenciar | `200` com metadados atualizados e itens |
| `DELETE /playlists/:id` | Gerenciar | `200` com `{ id, title, deleted: true }` ou `409` enquanto houver vínculos |
| `POST /playlists/:id/items` | Gerenciar | `201` com a playlist após acrescentar um item |
| `DELETE /playlists/:id/items/:itemId` | Gerenciar | `200` com a playlist após retirar um item e compactar a ordem |
| `PATCH /playlists/:id/items/order` | Gerenciar | `200` com a playlist reordenada |

Em ambos os catálogos, `page` começa em 1 e `pageSize` aceita inteiros de 1 a 100. O padrão é 50 para mídias e 20 para playlists. Mídias são ordenadas por criação e ID em ordem decrescente. Playlists são ordenadas por última atualização e ID em ordem decrescente. Os IDs de mídia, playlist e item são UUIDs distintos. [Cliente Web](../../apps/web/src/pages/configuracoes/display-media/api.ts)

## Upload e prévia

O multipart recebe um arquivo no campo `file`. Imagens aceitam JPEG, PNG e WebP. Vídeos aceitam MP4 e WebM. A validação compara MIME, extensão e assinatura inicial do arquivo. Dimensões e duração saem como `null` no upload. Os limites padrão são 25 MiB para imagens e 512 MiB para vídeos, ajustáveis por `DISPLAY_MEDIA_IMAGE_MAX_BYTES` e `DISPLAY_MEDIA_VIDEO_MAX_BYTES`.

O Multer usa o maior dos dois limites como teto comum e retorna `413` quando o ultrapassa. Depois, o serviço aplica o limite do tipo e retorna `400 display_media_file_too_large` para arquivo acima desse limite. Formato, extensão e assinatura incompatíveis também retornam `400`.

O serviço calcula SHA-256 e guarda os bytes sob uma chave relativa derivada do hash. O catálogo retorna a chave e o tamanho como texto decimal. Reenviar os mesmos bytes devolve `201` com o mesmo ID e os metadados do primeiro registro. Se a linha existir e faltar o objeto, reenviar os bytes recria o arquivo. O arquivo final é gravado antes da linha no banco, portanto uma falha na criação da linha pode deixar um objeto sem registro. [Dicionário de mídia](../references/database/display.md#publicdisplaymedia)

A prévia envia o MIME registrado, `Content-Disposition: inline` com o nome do arquivo e `Cache-Control: private, max-age=3600`. O Express atende intervalos e revalidação com ETag do arquivo. A ausência da linha retorna `404 display_media_not_found`; a ausência do objeto retorna `404 display_media_file_not_found`. O catálogo pode listar uma mídia cujo arquivo está indisponível.

## Metadados e itens de playlists

O título é aparado e tem de 1 a 160 caracteres. `defaultDisplaySeconds` aceita inteiros de 1 a 86.400, com padrão 10 na criação. PATCH vazio retorna `400 display_media_playlist_empty_update`. O DTO atual aceita `title: null` na etapa de validação, mas a escrita falha com `500` e preserva o registro. Omissão é o contrato para manter o campo.

O mesmo `mediaId` pode aparecer em vários itens. Adicionar põe o item no fim. A reordenação recebe `itemIds` com todo o conjunto atual exatamente uma vez. A remoção opera apenas sobre o item identificado naquela playlist. Ambas compactam as posições. Edição dos metadados e alterações dos itens incrementam somente a revisão de conteúdo dos Displays associados, inclusive as associações inativas. A revisão e a alteração da playlist são gravadas na mesma transação.

Excluir playlist ainda associada retorna `409 display_media_playlist_assigned`, inclusive quando os únicos vínculos estão inativos. A exclusão permitida apaga os itens por cascata. A mídia e seus arquivos continuam no catálogo. [Dicionário de playlists](../references/database/display.md#publicdisplaymediaplaylist) · [Dicionário de itens](../references/database/display.md#publicdisplaymediaplaylistitem)

`pnpm test:contracts` exercita Multer, guard, Prisma, PostgreSQL e arquivos descartáveis. Os bytes sintéticos não certificam decodificação dos formatos na TV. [Evidência](../validation/2026-11-19-display-media.md)
