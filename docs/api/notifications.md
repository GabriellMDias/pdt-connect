# Notificações e eventos SSE

O [controller](../../apps/api/src/notifications/notifications.controller.ts) e o [serviço](../../apps/api/src/notifications/notifications.service.ts) mantêm conteúdo compartilhado, vínculos de destinatário e avisos de atualização. [OpenAPI parcial](../references/api/notifications.openapi.json) · [Notification](../references/database/configuration.md#publicnotification) · [NotificationRecipient](../references/database/configuration.md#publicnotificationrecipient)

## Operações e acesso

Todas as rotas exigem JWT de usuário ativo e vinculado ao VRMaster. Lista, leitura, exclusão e stream usam o ID do guard; parâmetros/body com outro usuário não mudam o alvo. O POST atual não tem concessão nomeada nem escopo de loja/destinatário: qualquer identidade autenticada pode criar para os IDs informados, inclusive usuários inativos. Esse comportamento está registrado para decisão na [H-10](../human-actions.md#h-10); a documentação não altera o acesso.

| Método e rota sob `/api` | Contrato atual |
| --- | --- |
| `POST /notifications` | Cria conteúdo e vínculos em gravação aninhada, retorna o conteúdo com `recipients` e `201` |
| `GET /notifications/me` | Retorna `items`, `page`, `pageSize`, `total`, `totalPages` e `unreadCount` da própria identidade |
| `PATCH /notifications/:notificationId/read` | `read=true` grava o instante atual; `false` restaura `NULL`. Retorna o próprio vínculo |
| `PATCH /notifications/me/read-all` | Marca somente vínculos próprios ainda não lidos e retorna `{ count }` |
| `DELETE /notifications/:notificationId` | Apaga somente o vínculo próprio, retorna `{ count }`; mantém o conteúdo e outros destinatários |
| `GET /notifications/stream` | Mantém resposta `text/event-stream` com eventos da identidade conectada |

`notificationId` usa `ParseIntPipe`: texto fracionário/inválido recebe `400`; inteiro negativo ou ID sem vínculo chega à persistência. Marcar um vínculo ausente ou só de outro usuário retorna `404`. Excluir nesses casos retorna `200` com `count=0`, inclusive ao repetir. A exclusão da última entrega não apaga `Notification` e não há expurgo automático nesse fluxo.

## Criação, conteúdo e caixa de entrada

`type`, `title` e `message` são strings obrigatórias, sem enum, trim ou mínimo de tamanho; strings vazias são aceitas. `userIds` é array de inteiros, sem tamanho mínimo: vazio cria conteúdo sem destinatários. Destinatários repetidos recebem `409` pela chave única; usuário inexistente recebe `400` pela FK. A criação aninhada recusa o conjunto inteiro, sem cabeçalho/vínculo parcial.

`data` é opcional. Apesar da tipagem antiga mais estreita, o DTO não aplica validador de objeto: a persistência e as respostas aceitam objetos, arrays, escalares e `null`. Omissão retorna `data=null`. O pipe descarta campos extras; os IDs de conteúdo e vínculo vêm do banco. O conteúdo inclui data de criação em ISO, e o vínculo inclui `readAt` em ISO ou `null`.

A listagem projeta o vínculo com seu conteúdo, sem expor a lista completa de destinatários. Ordena pela criação do conteúdo, de modo decrescente, sem desempate adicional por ID. `unreadCount` considera todos os vínculos próprios não lidos, fora da página. Os três SELECTs usam a transação existente, sem promessa de snapshot serializável entre chamadas concorrentes.

O controller aplica conversão numérica e limita `page >= 1` e `1 <= limit <= 100`; o serviço aplica piso e fallback de valores não finitos. Padrões são página 1 e limite 10. Ex.: `page=2.9&limit=5.8` produz 2/5; texto inválido produz 1/10; `limit=0` produz 1 e `limit=Infinity` produz 100. Uma página além do fim permanece como solicitada, com `items=[]`; `totalPages` tem mínimo 1.

Marcar/desmarcar muda só o vínculo do chamador. Marcar tudo de novo retorna contagem zero. As mensagens de atualização servem para solicitar nova leitura; não substituem consultar o estado persistido.

## Stream e efeitos após gravar

Na [importação de tipos do Sankhya](cost-center-imports.md#sankhya-para-vrmaster-e-pdt), o vínculo local, a notificação e os destinatários usam a mesma transação. O serviço dispara `notification.created` e inicia a etapa de e-mail após o commit. Se o processo parar entre a confirmação e o disparo, a notificação persistida continua disponível na caixa de entrada. Esse fluxo não reenvia eventos ou e-mails automaticamente.

Na [criação manual com chave](cost-center-types.md#recuperação-do-aviso), um reenvio compatível pode concluir o aviso após falha. A API consome a pendência junto com a gravação da caixa. O reenvio preserva as decisões de leitura e exclusão dos usuários e não repete o disparo de um aviso já persistido.

A Web usa [EventSource](../../apps/web/src/context/NotificationsProvider.tsx) com token na query, alternativa reconhecida pelo guard comum ao Bearer. Não copie URLs autenticadas para logs ou evidências. O stream é autenticado ao abrir; não encerra automaticamente após desativação do usuário. A prova verificou que a conexão aberta continua recebendo e uma nova recebe `401`. Expiração durante a conexão não foi exercitada.

| Evento | `data` transmitido |
| --- | --- |
| `notification.created` | JSON com `notificationId`, após a criação persistir |
| `notification.updated` | JSON com `notificationId` e `read`, ou `{ readAll: true }` no lote |
| `notification.deleted` | JSON com o ID solicitado, mesmo quando `count=0` |
| `ping` | Texto vazio, a cada 25 segundos na implementação |

O `Subject` fica na memória da instância do serviço, filtrado por `userId`. Não há log persistido de eventos, replay por `Last-Event-ID` ou coordenação entre instâncias. Reconectar não reenvia eventos anteriores. O provedor Web recarrega a caixa ao receber eventos e ao voltar a ficar visível. A entrega não é uma garantia de fila durável.

Se `NOTIFICACOES_EMAIL_ATIVADO` estiver habilitado, o serviço inicia envio por destinatário válido após gravar, sem aguardar SMTP para responder. Falhas são registradas e não desfazem a criação. O ensaio HTTP deixa esse parâmetro falso e usa os serviços reais; não envia mensagens externas nem certifica SMTP, renderização do e-mail ou efeitos de emissores agendados.

## Verificação e evolução

`pnpm test:contracts` verifica sete cenários HTTP com banco descartável, incluindo eventos SSE reais e cancelamento das conexões. O teste de exportação compila os schemas JSON e distingue a resposta SSE das respostas de erro JSON. O inventário AST também reconhece `@Sse` como GET, sem adicionar uma rota à aplicação. [Evidência](../validation/2026-11-18-notifications.md)

A política de criação/revalidação segue a H-10. Validação de payload, retenção de conteúdo sem destinatário, coordenação/replay e homologação SMTP/Web ficam no [plano](../implementation-plan.md#próximos-incrementos-de-documentação), em mudanças próprias.

O [guia das modais Web](../components/dialogs.md) descreve confirmação e apresentação dos detalhes. Seus exemplos testam componentes reais com estado sintético, sem substituir a prova HTTP/SSE ou certificar a jornada completa de notificações.
