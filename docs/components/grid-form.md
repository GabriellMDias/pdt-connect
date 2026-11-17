# GridForm: CRUDs da Web

Use o [GridForm existente](../../apps/web/src/components/crud/GridForm.tsx) nos cadastros com lista, seleção e formulário de criação/edição na mesma tela. Ele compõe busca, ordenação, paginação local, exportação, navegação entre registros e confirmação de exclusão. A feature fornece os callbacks, o formulário e as permissões. Preserve a autorização efetiva na API.

O [contrato gerado](../references/components/web.md#gridform) apresenta os tipos reais e inclui o [exemplo TSX verificável](../../apps/web/test/components/grid-form.example.tsx). Na página de [demonstrações locais](previews.md), selecione GridForm para usar o mesmo exemplo, com dados em memória e controles para concluir ou recusar a consulta e as gravações. Na aplicação, esses callbacks continuam usando o cliente HTTP do domínio.

## Dados, busca e identidade

| Prop | Responsabilidade do consumidor |
| --- | --- |
| `idOf(row)` | Retornar a chave estável do registro, como string ou número. |
| `columns` | Definir chave, título, largura, renderização e ordenação. `sortable` habilita o ciclo ascendente, descendente e sem ordenação; `sortAccessor`/`sortCompare` refinam a comparação. |
| `fetchAll({ search })` | Retornar `Promise<T[]>`; aplicar filtros do domínio quando necessário. Manter referência estável, por exemplo com `useCallback`. |
| `createItem(data)` | Retornar uma Promise que conclui após a criação, ou rejeita em caso de falha. |
| `updateItem(id, data)` | Atualizar pela chave recebida, preservando o contrato do domínio. |
| `deleteItem(id)` | Excluir pela chave recebida e rejeitar quando a API recusar. |

A carga inicial e as mudanças de busca acionam `fetchAll` após debounce de 250 ms; o reload depois de gravar é direto. O componente também filtra os registros recebidos com `JSON.stringify(row).toLowerCase().includes(search.toLowerCase())`, além de ordenar e paginar localmente. Assim, `fetchAll` não é o único filtro; até campos não exibidos podem participar dessa busca textual. Não apresentar esse fluxo como paginação remota nem como garantia de pesquisa por colunas específicas.

Callbacks declarados novamente a cada render podem reiniciar o efeito de carga. Use funções estáveis e mantenha os dados/caches da feature fora da composição visual. O exemplo usa referências estáveis e dados sintéticos; não define um armazenamento para o produto.

Clique seleciona uma linha e duplo clique abre a edição quando permitida. A navegação Anterior/Próximo segue a lista filtrada e ordenada. A exportação recebe essa lista inteira, incluindo páginas não exibidas. `exportFileName` e `exportTitle` controlam os nomes; confira os formatadores da feature antes de exportar dados reais.

## Formulário e permissões

`renderForm` recebe `initial`, `onCancel`, `onSubmit`, `submitting`, `isEdit` e `maySubmit`. O formulário é responsável por associar rótulos aos campos, validar sua entrada e aplicar os estados de bloqueio. Passe `initial.id` (ou a chave equivalente do domínio) como segundo argumento de `onSubmit` na edição: o `GridForm` escolhe criar ou atualizar pela presença desse argumento.

| Estado | Comportamento atual |
| --- | --- |
| Carga inicial pendente | Loader com status; a tabela e a toolbar ainda não aparecem. |
| Primeira consulta rejeitada | Mensagem da falha e botão **Tentar novamente**. |
| Lista carregada sem resultados | `EmptyState`; a ação Novo depende de `canCreate`. |
| Criação/edição pendente | `submitting=true`; o formulário consumidor desabilita os controles pertinentes. |
| Callback de gravação rejeitado | Erro é exibido e o formulário mantém os valores; o consumidor permite corrigir ou repetir. |
| Gravação concluída | Recarrega os dados e volta à grade. |
| Cancelamento do formulário | Descarta a seleção e volta à grade, sem chamar os callbacks de gravação. |

`canCreate` é booleano. `canEdit` e `canDelete` aceitam booleano ou função por linha, inclusive com linha indefinida. Gates omitidos permitem a ação na interface. `maySubmit` expõe a decisão vigente ao formulário. O componente confere os gates antes de criar/atualizar e ao abrir a confirmação de exclusão; o callback de confirmação já aberto não revalida `canDelete`. Essas verificações não substituem permissões nem escopo de loja no backend.

`initialMode` escolhe grade ou formulário. `actionsForRow` fornece ações extras com rótulo, estado desabilitado e callback. Se usar `allowWithoutSelection`, trate a linha ausente no callback, embora sua assinatura atual declare `T`. O guia não transforma esses callbacks em autorização de negócio.

## Exclusão e acessibilidade

A exclusão abre o `ConfirmDialog` de [primitives.tsx](../../apps/web/src/components/crud/primitives.tsx). Cancelar mantém a linha sem chamar `deleteItem`; confirmar chama o callback e recarrega a lista. Em falha do callback, o diálogo fecha e a mensagem aparece. O teste sintético verifica a preservação da linha quando o callback recusa a exclusão antes de gravar; um efeito já confirmado pela API precisa de análise própria em caso de erro posterior.

O `ConfirmDialog` usa o Dialog MUI já adotado na Web, mantendo as superfícies PDT e os callbacks existentes. Tem `role=dialog`, nome pelo título, descrição pela mensagem e semântica modal. Cancelar recebe o foco inicial; Enter nesse estado cancela. Tab e Shift+Tab permanecem dentro da confirmação. Cancelar, Escape e clique no backdrop chamam `onCancel`; a ação de confirmação chama `onConfirm`. O MUI gerencia a transição e restaura o foco ao controle de origem quando ele permanece montado. Se uma exclusão/reconsulta remover esse controle, a tela consumidora precisa definir seu próximo foco.

O componente também é usado pela [confirmação de estorno do Consumo](../../apps/web/src/pages/estoque/consumo/ConsumoPage.tsx). Ele mantém o contrato `open`, título, mensagem, textos das ações e callbacks; não aplica regras de exclusão ou estorno. `WorkspaceDialog` continua sendo a composição de área de trabalho, com cabeçalho e contrato próprios. `IconButton` encaminha `autoFocus` nativo; na confirmação, esse recurso pertence à ação de cancelamento.

A toolbar usa botões com nome acessível e a busca tem `aria-label="Buscar"`. O formulário da feature deve fornecer os nomes dos campos. As linhas atuais usam clique/duplo clique, sem seleção por teclado equivalente. A confirmação não tem estado `busy` nem bloqueio de envio pendente; o callback aberto também não revalida o gate de exclusão. Coordenação da operação, duplicidade e acesso continuam com o consumidor/API e têm evolução própria no plano.

## Verificação

`pnpm test:components` verifica tipos e seis cenários específicos do GridForm com React, MUI, CSS PDT e cliques reais: carga/falha/retry/vazio; criação e edição com envio pendente; exclusão cancelada, recusada e concluída; busca, ordenação e gates; foco/teclado da confirmação; tema e cancelamento por backdrop a 390 px. O host também serve o exemplo no portal isolado. [Exemplo original](../validation/2026-11-16-grid-form.md) · [Confirmação acessível](../validation/2026-11-17-confirm-dialog.md)

Os callbacks do exemplo são sintéticos. A prova cobre o foco da confirmação na composição do GridForm; não exercita a API, o estorno real do Consumo, o shell do produto, exportações, todos os tamanhos de página, ações extras ou concorrência de consultas, nem certifica leitor de tela ou contraste completo. Esses fluxos devem ser verificados nos consumidores e no [plano](../implementation-plan.md#próximos-incrementos-de-documentação).
