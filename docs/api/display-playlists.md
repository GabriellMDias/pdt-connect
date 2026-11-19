# Playlists associadas ao Display

A Web associa playlists existentes ao Display lógico. A associação tem ordem, indicador de atividade e agenda próprios. A mesma playlist pode participar de vários Displays. Este contrato trata os vínculos. A TV obtém programação e arquivos pelo contrato de conteúdo. [OpenAPI](../references/api/display-playlist.openapi.json) · [Dicionário](../references/database/display.md#publicdisplaymediaplaylistassignment) · [Catálogo de mídias e playlists](display-media.md) · [Conteúdo da TV](display-content.md)

## Operações

Os caminhos partem de `/api/displays/:displayId/playlists`. O identificador da rota é o UUID do Display lógico. `assignmentId` identifica o vínculo, enquanto `playlistId` identifica o catálogo de playlists. A API usa JWT de operador e as concessões abaixo.

| Operação | Concessão | Efeito |
| --- | --- | --- |
| `GET /` | `displays:consultar` | `200` com vínculos ativos e inativos por posição |
| `POST /` | `displays:editar` | `201` com o vínculo de uma playlist existente ao fim da ordem. `active` omitido ou nulo assume `true` |
| `PATCH /order` | `displays:editar` | `200` após ordenar todo o conjunto de vínculos, inclusive os inativos |
| `PATCH /:assignmentId` | `displays:editar` | `200` após substituir a regra de agenda |
| `PATCH /:assignmentId/active` | `displays:editar` | `200` após gravar o booleano `active` |
| `DELETE /:assignmentId` | `displays:editar` | `200` após remover o vínculo e compactar as posições |

Todos os sucessos retornam a coleção atual com revisões, localização e fuso do Display. Campos de localização/fuso podem ser nulos. `mediaCount` conta itens, inclusive repetições da mesma mídia. `totalSizeBytes` soma uma vez por mídia na playlist e é serializado como texto decimal. Playlists vazias retornam `0` itens e `"0"` bytes. A leitura não abre arquivos de mídia. [Cliente Web](../../apps/web/src/pages/configuracoes/displays/api.ts)

Os guards retornam `401` para identidade ausente ou inválida e `403` quando falta a concessão. UUID inválido, DTO inválido ou regra incompatível retornam `400`. Display, playlist ou vínculo ausente retornam `404`, inclusive quando o vínculo pertence a outro Display. Repetir a associação da mesma playlist na mesma tela retorna `409 display_playlist_already_assigned`.

## Agendas no fuso local

Criar uma associação e editar sua agenda exigem fuso IANA válido na tela. Sem fuso, a API retorna `400 display_timezone_required`. A consulta, a reordenação, a ativação e a desvinculação usam a existência do Display como pré-requisito.

| Tipo | Campos e interpretação |
| --- | --- |
| `SPECIFIC_PERIOD` | `specificStartLocal` e `specificEndLocal` em `YYYY-MM-DDTHH:mm`, sem offset. Fim posterior ao início e exclusivo na reprodução |
| `WEEKLY` | Um a sete `weekdays` ISO distintos, de 1 para segunda-feira a 7 para domingo. A janela diária pode ser omitida |
| `WEEKLY_WITH_DATE_RANGE` | Regra semanal com `validFromLocalDate` e `validUntilLocalDate` em `YYYY-MM-DD`. As datas são inclusivas e podem ser iguais |

Uma janela diária aceita os dois horários `HH:mm` ou nenhum. Horários iguais são inválidos. Se o fim é anterior ao início, a janela atravessa a meia-noite. Na TV, a parte após a meia-noite pertence ao dia de início da ocorrência, inclusive ao verificar os limites de vigência. Datas e horários precisam existir no calendário. A resposta ordena os dias e devolve campos que não se aplicam como `null`, ou `[]` para os dias de um período específico. O PATCH de agenda recebe a regra completa e mantém o vínculo e sua atividade. [Agenda da TV](../../apps/pdt-display/src/content/schedule.ts)

## Ordem, revisões e integridade

`assignmentIds` deve conter todos os UUIDs v4 de associação da tela exatamente uma vez. Lista vazia ou duplicada falha na validação. Conjunto incompleto ou com vínculo de outra tela recebe `400 display_playlist_invalid_order`. Reordenar e desvincular produzem posições inteiras de zero em diante. A etapa intermediária usa posições acima do máximo atual para respeitar o limite não negativo e a unicidade durante a transação.

As mutações desse controller adquirem um lock transacional por Display e incrementam `configurationRevision` e `contentRevision` na mesma gravação dos vínculos. A coleção do sucesso é consultada após a transação. Se houver outra edição logo depois, a consulta pode refletir essa edição. Desvincular preserva a playlist, seus itens, as mídias e os vínculos de outros Displays. [Configuração enviada à TV](display-configuration.md)

A prova usa as migrations, guard, serviço e Prisma reais em PostgreSQL 16 descartável. Os testes cobrem o contrato administrativo. A reprodução e os arquivos têm provas próprias. [Evidência](../validation/2026-11-19-display-playlists.md) · [Continuidade do PDT Display](../applications/display/content-continuity.md)
