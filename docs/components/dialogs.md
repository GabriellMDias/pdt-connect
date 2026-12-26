# Diálogos e confirmações Web

As implementações existentes têm contratos diferentes. Consulte o [catálogo Web](../references/components/web.md), os consumidores e a tabela antes de reutilizar ou substituir uma delas. Esta documentação não unifica componentes nem muda o comportamento das telas.

| Componente | Uso e responsabilidade | Foco e fechamento atuais |
| --- | --- | --- |
| `WorkspaceDialog` | Área de trabalho com conteúdo; consumidor controla montagem, `busy` e `nestedDialog` | MUI coordena foco, Escape e backdrop; busy/contexto aninhado bloqueiam fechar. O contexto aninhado desativa o confinamento do diálogo pai |
| `ConfirmDialog` em `crud/primitives.tsx` | Confirmação usada pelo GridForm, com `busy`, callbacks e textos próprios | MUI, título/descrição associados e Cancelar como foco inicial; bloqueia Escape/backdrop/botões durante busy |
| `ConfirmModal` | Confirmação controlada por `open`/`loading`, usada por arquivos, notificações, Display, dashboards e outras features | Botões e backdrop próprios; não oferece a coordenação de foco/Escape das implementações MUI |
| `NotificationDetailsModal` | Apresentação de `NotificationRecipient` em Layout e NotificationsPage | Botão Fechar e backdrop próprios; não consulta API, altera leitura ou navega pelo payload |
| `ScreenPermissionsModal` | [Administração dos acessos da tela](../api/permissions.md#salvamento-e-recuperação-na-web) para vários usuários | Bloqueia Fechar, Cancelar e clique no fundo enquanto grava e confirma. Recarregar faz apenas leitura. A exclusão confirmada de uma conta retira só a linha afetada. |

## ConfirmModal

`open=false` não monta conteúdo. O consumidor fornece título, mensagem e callbacks. Os textos padrão são Confirmar/Cancelar; `confirmTone` usa `primary` ou `danger`. Mensagem é texto, preservando quebras de linha e escapando marcação HTML.

Cancelar, o ícone Fechar e `mousedown` diretamente no fundo chamam `onCancel`; clicar no conteúdo não fecha. Confirmar chama `onConfirm`, sem aguardar sua Promise ou decidir o resultado. O consumidor controla a operação, a falha e o fechamento. Passar `loading` desativa os três botões e ignora o fundo; sem essa prop o componente não deduplica efeitos nem impede reentrância. Isso não substitui autorização, transação ou idempotência na API.

O [exemplo tipado](../../apps/web/test/components/confirm-modal.example.tsx) mantém contadores locais e oferece controles explícitos para concluir ou falhar uma resposta sintética. Na falha, mantém o diálogo aberto para nova confirmação; no sucesso, fecha. Esses controles não são uma implementação de backend ou um fluxo adicional do produto. Selecione ConfirmModal nas [demonstrações](previews.md).

## NotificationDetailsModal

`open=false` ou `item=null` não montam o diálogo. Não há carregamento próprio: obtenha o vínculo no fluxo existente. A modal apresenta título, mensagem e `createdAt`; não mostra `data` ou a lista de destinatários. Datas válidas usam locale/fuso do navegador; texto de data inválida é mantido. Título e mensagem são texto, e a mensagem preserva quebras de linha.

Fechar e `mousedown` diretamente no fundo chamam `onClose`; o consumidor altera `open`/`item`. Abrir e fechar não marcam leitura. A página e o Layout continuam donos das ações de leitura e navegação. [Contrato HTTP e SSE](../api/notifications.md) · [Exemplo tipado](../../apps/web/test/components/notification-details.example.tsx) · [Demonstrações](previews.md), opção NotificationDetailsModal.

## Acessibilidade e limites da prova

As três modais próprias declaram `role=dialog`/`aria-modal` e nomeiam Fechar, mas não ligam título/descrição por ARIA nem coordenam foco inicial, confinamento, restauração ou Escape. `aria-modal` sozinho não implementa essas interações. Não atribua a elas as garantias verificadas do WorkspaceDialog ou do ConfirmDialog. A padronização desses comportamentos deve ser uma mudança própria, com revisão dos consumidores, sobreposição de diálogos e identidade visual.

Seis cenários de `pnpm test:components` verificam cancelamento sem confirmação, botões nativos por teclado, bloqueio durante loading, falha/retry, ausência de item, texto/datas e encaixe de conteúdo sintético em 390×844: confirmação clara e detalhes escuros. O portal exercita os mesmos exports isolados. Não há API, destinatário real ou chamada externa, e a prova não certifica leitor de tela, contraste, foco completo ou conteúdo arbitrariamente longo. [Evidência](../validation/2026-11-18-living-modal-examples.md)
