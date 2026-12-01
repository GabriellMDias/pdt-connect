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
| `deleteItem(id)` | Retornar uma Promise que conclui após excluir pela chave recebida ou rejeita quando a API recusar. Não encerrar antes do efeito real. |

A carga inicial e as mudanças de busca acionam `fetchAll` após debounce de 250 ms; o reload depois de gravar é direto. O componente também filtra os registros recebidos com `JSON.stringify(row).toLowerCase().includes(search.toLowerCase())`, além de ordenar e paginar localmente. Assim, `fetchAll` não é o único filtro; até campos não exibidos podem participar dessa busca textual. Não apresentar esse fluxo como paginação remota nem como garantia de pesquisa por colunas específicas.

Callbacks declarados novamente a cada render podem reiniciar o efeito de carga. Use funções estáveis e mantenha os dados/caches da feature fora da composição visual. O exemplo usa referências estáveis e dados sintéticos; não define um armazenamento para o produto.

Clique ou Espaço selecionam uma linha; duplo clique ou Enter abrem a edição quando permitida. Tab percorre as linhas da página renderizada e os controles que elas contêm; receber foco sozinho não muda a seleção. A navegação Anterior/Próximo segue a lista filtrada e ordenada. A exportação recebe essa lista inteira, incluindo páginas não exibidas. `exportFileName` e `exportTitle` controlam os nomes; confira os formatadores da feature antes de exportar dados reais.

## Formulário e permissões

`renderForm` recebe `initial`, `onCancel`, `onSubmit`, `submitting`, `isEdit` e `maySubmit`. O formulário é responsável por associar rótulos aos campos, validar sua entrada e aplicar os estados de bloqueio. Passe `initial.id` (ou a chave equivalente do domínio) como segundo argumento de `onSubmit` na edição: o `GridForm` escolhe criar ou atualizar pela presença desse argumento.

Ao abrir por Incluir/Novo, alternância para formulário, duplo clique ou Enter na linha, o GridForm registra a origem do foco. O formulário é uma região nomeada pelo título “Novo registro” ou “Editar: ID”, com `tabIndex=-1`. Se o foco continuar na origem, cair no body ou perder seu elemento, a região recebe o foco após montar; Tab segue para o primeiro controle pela ordem nativa. O efeito acontece uma vez nessa transição, sem selecionar campos por query global.

O consumidor pode aplicar `autoFocus` ou escolher outro controle. Se o foco já estiver dentro do formulário ou tiver sido movido para outro elemento, o fallback o preserva. Montar com `initialMode="form"` não solicita foco automaticamente. Formulários que carregam campos depois da abertura continuam responsáveis por seu foco específico; o fallback é a região, não uma busca por inputs.

Ao cancelar ou voltar depois de gravar e recarregar, a grade recebe foco na região “Grade: título”, com fallback de título “Registros”. A região usa `tabIndex=-1`; Tab segue para os controles disponíveis pela ordem nativa, começando pela busca na grade carregada. Não há seleção automática de linha nem restauração por ID de um botão removido. Na montagem inicial da grade, essa região não pede foco.

O pedido de retorno só é registrado se, ao sair, o foco estiver no formulário, no body ou sem elemento conectado. Se o usuário focar outro controle enquanto a gravação/recarga está pendente, ou o consumidor escolher foco externo antes de cancelar, esse destino prevalece. Depois da montagem, o fallback também preserva foco já escolhido dentro da grade ou em outro elemento. A transição usa refs da própria instância e o efeito de mudança de modo, sem temporizador ou query global de controles.

Durante a gravação e a recarga o formulário continua montado; rejeitar o callback de gravação mantém o formulário e seus valores. O retorno segue o tratamento de carga existente: `load` registra a falha da reconsulta e não a relança, portanto uma escrita concluída ainda pode voltar à grade com erro de carga. O fallback não altera essa semântica nem repete a escrita.

| Estado | Comportamento atual |
| --- | --- |
| Carga inicial pendente | Loader com status; a tabela e a toolbar ainda não aparecem. |
| Primeira consulta rejeitada | Mensagem da falha e botão **Tentar novamente**. |
| Lista carregada sem resultados | `EmptyState`; a ação Novo depende de `canCreate`. |
| Criação/edição pendente | `submitting=true`; o formulário consumidor desabilita os controles pertinentes. |
| Callback de gravação rejeitado | Erro é exibido e o formulário mantém os valores; o consumidor permite corrigir ou repetir. |
| Gravação concluída | Recarrega os dados e volta à grade. |
| Cancelamento do formulário | Descarta a seleção e volta à grade, sem chamar os callbacks de gravação. |
| Exclusão pendente | Confirmação informa processamento e bloqueia ações/fechamento até o callback e a recarga terminarem. |

`canCreate` é booleano. `canEdit` e `canDelete` aceitam booleano ou função por linha, inclusive com linha indefinida. Gates omitidos permitem a ação na interface. `maySubmit` expõe a decisão vigente ao formulário. O componente confere os gates antes de criar/atualizar, ao abrir a confirmação e imediatamente antes de excluir. A confirmação guarda a linha e a chave escolhidas; avalia o `canDelete` atual sobre essa linha capturada. Um gate revogado fecha a confirmação com erro, sem chamar `deleteItem`. Isso não verifica permissões no servidor nem atualiza automaticamente o registro capturado.

`initialMode` escolhe grade ou formulário. `actionsForRow` fornece ações extras com rótulo, estado desabilitado e callback. Se usar `allowWithoutSelection`, trate a linha ausente no callback, embora sua assinatura atual declare `T`. O guia não transforma esses callbacks em autorização de negócio.

## Exclusão e acessibilidade

A exclusão abre o `ConfirmDialog` de [primitives.tsx](../../apps/web/src/components/crud/primitives.tsx). Cancelar mantém a linha sem chamar `deleteItem`; confirmar chama o callback e recarrega a lista. Em falha do callback, o diálogo fecha e a mensagem aparece. O teste sintético verifica a preservação da linha quando o callback recusa a exclusão antes de gravar; um efeito já confirmado pela API precisa de análise própria em caso de erro posterior.

Depois da confirmação, o GridForm mantém um bloqueio síncrono por instância e o estado `deleting` até `deleteItem` e a recarga da lista terminarem. Ativações repetidas são ignoradas; Cancelar, Escape e backdrop ficam bloqueados nesse intervalo. Uma falha libera o bloqueio e permite nova confirmação explícita. Cancelar antes do início descarta o alvo. O mecanismo não garante processamento único após reload, em outra aba ou no servidor; efeitos, idempotência e recuperação da API continuam com o domínio.

O `ConfirmDialog` usa o Dialog MUI já adotado na Web, mantendo as superfícies PDT e os callbacks existentes. Tem `role=dialog`, nome pelo título, descrição pela mensagem e semântica modal. Cancelar recebe o foco inicial; Enter nesse estado cancela. Tab e Shift+Tab permanecem dentro da confirmação. Quando livre, Cancelar, Escape e backdrop chamam `onCancel`; confirmar chama `onConfirm`. O MUI restaura o foco à origem quando ela continua focalizável. Após excluir/reconsultar ou perder o gate, a tela consumidora precisa definir seu próximo foco.

`busy` é opcional e começa como `false`, preservando os consumidores existentes. Com `busy=true`, o diálogo marca `aria-busy`, anuncia “Processando...” em `role=status`, desabilita as duas ações e bloqueia Escape/backdrop. O consumidor controla a Promise e o estado; o diálogo não inicia, repete ou cancela requisições.

O componente também é usado pela [confirmação de estorno do Consumo](../../apps/web/src/pages/estoque/consumo/ConsumoPage.tsx). Ele mantém o contrato `open`, título, mensagem, textos das ações e callbacks; não aplica regras de exclusão ou estorno. `WorkspaceDialog` continua sendo a composição de área de trabalho, com cabeçalho e contrato próprios. `IconButton` encaminha `autoFocus` nativo; na confirmação, esse recurso pertence à ação de cancelamento.

A toolbar usa botões com nome acessível e a busca tem `aria-label="Buscar"`. A tabela recebe o título como nome acessível, com fallback “Registros”, e uma instrução associada às linhas. As linhas mantêm a semântica HTML de tabela, com `aria-selected` e foco visível. A especificação [WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/#row) admite o estado de seleção no papel de linha.

Com a própria linha em foco, Espaço seleciona e Enter seleciona/abre a edição pelo gate vigente; uma linha protegida continua selecionável. Os atalhos não executam gravação ou exclusão. Eventos vindos de botões, inputs ou outros descendentes continuam com esses controles; modificadores, IME e repetição também não repetem a ação da linha. A ativação nativa de um botão ainda produz seu clique regular, preservando a propagação para a seleção da linha da composição existente. Durante carga/confirmação/exclusão pendente, o handler da linha recusa ativação. Busca, ordenação e paginação determinam as linhas montadas; não há salto automático entre páginas por teclas de seta.

O formulário da feature deve fornecer nomes dos campos e pode definir foco específico, com prioridade sobre os fallbacks descritos acima. Foco após exclusão/reconsulta ou perda do gate continua como evolução própria na composição consumidora. A prova não certifica leitor de tela nem a navegação de todas as composições de células do produto.

## Verificação

`pnpm test:components` verifica tipos e oito cenários específicos do GridForm com React, MUI, CSS PDT e cliques/teclas reais: carga/falha/retry/vazio; criação e edição com envio pendente; exclusão cancelada, recusada e concluída; busca, ordenação e gates; foco/teclado da confirmação; tema e backdrop a 390 px; seleção por Tab/Espaço/Enter e gates de teclado. O host também serve o exemplo no portal isolado. [Exemplo original](../validation/2026-11-16-grid-form.md) · [Confirmação acessível](../validation/2026-11-17-confirm-dialog.md)

Três cenários adicionais usam uma [fixture tipada de callbacks pendentes](../../apps/web/test/components/grid-form-delete.fixture.tsx), fora dos exemplos do portal. O runner conclui/rejeita a operação sintética e altera a prop do gate; as ações da interface usam cliques/teclado reais. Os testes conferem bloqueio até o fim da recarga, erro/retry e perda do gate depois de abrir o diálogo. A fixture e seu controlador de teste ficam fora do build do produto. [Evidência](../validation/2026-11-17-grid-form-delete.md)

Os callbacks do exemplo são sintéticos. A prova cobre o foco da confirmação na composição do GridForm; não exercita a API, o estorno real do Consumo, o shell do produto, exportações, todos os tamanhos de página, ações extras ou concorrência de consultas, nem certifica leitor de tela ou contraste completo. Esses fluxos devem ser verificados nos consumidores e no [plano](../implementation-plan.md#próximos-incrementos-de-documentação).

Dois cenários da [fixture de teclado](../../apps/web/test/components/grid-form-keyboard.fixture.tsx) acrescentam 23 registros, paginação, ordenação/busca e células com botão/input nativos. Conferem que os eventos dessas células continuam próprios e que a ativação usa a linha atualmente renderizada. A fixture tipada fica fora dos exemplos do portal e do artefato de produto. O portal verifica a seleção por teclado dentro do iframe do exemplo existente. [Evidência](../validation/2026-11-18-grid-form-keyboard.md)

Três cenários da [fixture de foco](../../apps/web/test/components/grid-form-focus.fixture.tsx) verificam criação/edição com fallback, Tab até o primeiro campo, prioridade do autofocus e de foco externo escolhido pelo consumidor e montagem direta em formulário. Conferem ausência de mutações inesperadas. O exemplo vivo também verifica Enter seguido de foco na região/campo, e o portal percorre essa abertura no iframe. A fixture de foco é tipada e isolada do produto/portal. [Evidência](../validation/2026-11-18-grid-form-focus.md)

Outros três cenários na mesma fixture verificam cancelamento de criação/edição e formulário inicial, foco externo escolhido ao cancelar, retorno após escrita e recarga pendentes, falha com retry explícito e foco externo durante cada fase. O runner apenas conclui/rejeita I/O sintética; as ações e mudanças de foco usam controles reais. O exemplo e o portal verificam cancelamento seguido de região da grade e Tab na busca. [Evidência do retorno](../validation/2026-11-18-grid-form-return-focus.md)
