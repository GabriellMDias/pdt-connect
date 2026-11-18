# MultiSelect

`MultiSelect` é o controle compartilhado de seleção local/remota usado pelos seletores de lojas e centros e pelos parâmetros dos dashboards. Reuse esses consumidores quando eles já forem donos da carga e das permissões. O controle base recebe opções e estado; não busca dados nem concede acesso. [Fonte](../../apps/web/src/components/inputs/MultiSelect.tsx) · [Tipos e exemplo gerados](../references/components/web.md#multiselect) · [Demonstrações locais](previews.md), selecione MultiSelect.

## Contrato controlado

Passe `options`, `value` como array e `onChange`, inclusive com `single=true`. Os IDs precisam ser únicos após `String(value)`: `1` e `"1"` representam a mesma opção. No modo múltiplo, a seleção é comparada e emitida como strings. No modo único, escolher uma opção emite um array com seu valor original e fecha o menu. O consumidor mantém o valor selecionado e aplica as conversões exigidas pelo contrato de negócio.

| Prop | Padrão e responsabilidade |
| --- | --- |
| `ariaLabel` | Nome fornecido pelo consumidor para botão, busca e listbox |
| `searchable` | `true`; busca local por rótulo ou busca controlada por `remote` |
| `showSelectAll` / `clearable` | `true`; ações em lote e limpeza. `single` oculta a ação em lote |
| `single` | `false`; o consumidor deve limitar o array quando usar seleção única |
| `portal` | `false`; `true` monta Popover MUI fora do contêiner, útil em áreas com recorte |
| `virtualized` | `false`; `true` monta apenas a janela de opções e margem de overscan |
| `maxMenuHeight` | `240`; limite da área rolável de opções |
| `showValueInLabel` | `false`; `true` exibe `ID - rótulo` e permite pesquisar ID localmente |
| `selectedLabels` | Cache de rótulos de valores selecionados ausentes na página de opções |
| `onOpenChange` | Recebe o estado aberto/fechado, inclusive o `false` inicial |
| `disabled` | Fecha o menu e bloqueia interação sem limpar seleção/busca; reabilitar não reabre automaticamente |

Trocar `options` não limpa nem normaliza `value`. Para uma única seleção sem opção carregada, o rótulo vem de `selectedLabels` ou do próprio ID. Para várias, o botão mostra a contagem. O consumidor define quando invalidar uma escolha, preservar um rótulo ou recuperar uma seleção inicial.

`disabled=true` fecha tanto o menu inline quanto o Popover, desabilita seus controles e impede seleção individual/em lote, limpeza, busca, retry e carga adicional. Os handlers também conferem a prop durante a saída do Popover. `onOpenChange` acompanha a abertura efetiva, inclusive o fechamento por desativação. Seleção, query local e busca remota controlada são preservadas. Ao reabilitar, o usuário precisa abrir novamente.

Desativar não cancela uma Promise ou invalida a resposta de uma carga já iniciada. O consumidor continua dono de cancelamento, concorrência e atualização de opções/erros; uma conclusão tardia pode atualizar os dados recebidos, mas não reabre o controle nem emite uma nova seleção. Defina o próximo foco na tela quando o gatilho ficar desabilitado; ele não pode receber a restauração de foco normal do Popover.

## Busca e seleção em lote

No modo local, a busca compara rótulos sem distinguir maiúsculas/minúsculas; não remove acentos. Com `showValueInLabel`, também compara IDs. A busca permanece ao fechar e reabrir o menu. Selecionar todas considera todas as opções habilitadas de `options`, mesmo que a busca mostre uma só. Desmarcar todas ou limpar emite `[]`, inclusive removendo valores ausentes das opções.

No modo remoto, o componente exibe `options` como recebidas e encaminha a busca para `remote.onSearch`, sem filtrar ou requisitar dados. A ação em lote acrescenta/remove somente os IDs habilitados carregados e preserva outras seleções. O rótulo da ação usa “carregadas” quando há busca, mais páginas ou limite. Limpar continua removendo toda a seleção.

## Carga remota e virtualização

O consumidor controla `remote.search`, `loading`, `hasMore`, `error`, `capped` e seus callbacks. Ele é responsável por paginação, cancelamento, cache, deduplicação e coordenação de chamadas concorrentes. O controle não mantém um lock de requisição próprio. O exemplo usa páginas sintéticas de 120 itens, concluídas manualmente sem rede; esse tamanho pertence à demonstração, não ao contrato do componente.

| Estado | Apresentação e callbacks |
| --- | --- |
| `loading` | Mostra `role=status`; com lista vazia, desabilita a ação em lote. Opções já recebidas e limpeza permanecem disponíveis |
| `error` | Mostra `role=alert` e “Tentar novamente”, que chama `onRetry` |
| `hasMore` | Mostra “Carregar mais” quando não há carga, erro ou limite |
| Rolagem perto do fim | Chama `onLoadMore` com os mesmos gates, a até 72 px do fim |
| `capped` | Oculta carga adicional e pede para refinar a busca |
| Sem opções e sem carga | Mostra “Sem opções”; isso não elimina valores controlados |

`virtualized` usa a implementação existente de TanStack Virtual, com estimativa de 36 px por linha. O viewport usa callback ref em estado, como o filtro de colunas, para conectar o virtualizador depois da montagem do Popover. Isso evita a lista vazia mesmo com opções recebidas. A virtualização reduz o DOM; não pagina dados ou aplica um limite total de seleção. Confira rolagem, altura, rótulos e teclado na composição consumidora. O exemplo exercita 240 opções carregadas em duas páginas.

## Teclado, foco e limites atuais

O botão informa `aria-haspopup=listbox` e `aria-expanded`. A lista usa `aria-multiselectable`, e as linhas usam `role=option` e `aria-selected`. O consumidor fornece `ariaLabel`; o controle não recebe um `label` visual persistente como prop.

Enter, Espaço ou seta para baixo no gatilho abrem o menu. A busca recebe foco quando presente. No menu, seta para baixo move o foco à próxima opção habilitada e seta para cima à anterior, sem circular nos extremos. A partir da busca ou da região do menu, elas começam na primeira ou na última opção habilitada, respectivamente. Lista vazia ou só com opções desabilitadas mantém o foco atual. Teclas com modificadores e composição de texto preservam seu comportamento. Enter no input não seleciona. Escape fecha; no modo inline, clique fora também fecha.

O destaque acompanha o foco DOM recebido por seta, Tab ou clique. Enter/Espaço usam a ativação nativa do botão da opção focada, mesmo com o ponteiro sobre outra linha. Com virtualização, a seta posiciona a janela e uma ref entrega o foco após a opção montar; a busca, o fechamento e a troca de opções descartam o pedido de foco pendente. Tab mantém a ordem nativa dos controles montados, incluindo a janela virtual; não percorre de uma vez todas as opções fora do DOM.

Os botões de selecionar/desmarcar lote, limpar, carregar mais e tentar novamente mantêm a ativação nativa por Enter/Espaço. O handler do menu reconhece esses botões, inclusive quando o evento vem de um descendente, e entrega a ativação ao próprio controle. Assim, a tecla executa o callback do botão em foco em vez de ativar a opção destacada. A regra se aplica aos modos inline e portal. Lotes continuam com a semântica local/remota descrita acima; carga/retry preservam a seleção controlada.

No inline, Escape e a escolha em modo único devolvem o foco ao gatilho conectado e habilitado quando o foco ainda pertence ao menu. Escape não altera seleção/busca e não propaga o fechamento ao contêiner externo. Se `onChange` mover explicitamente o foco para fora, esse destino prevalece. Clique fora fecha sem substituir o foco do alvo clicado. A restauração ocorre durante a ação, sem efeito global de fechamento ou temporizador. O Popover MUI continua responsável pelo fechamento externo e pela restauração no portal.

O controle usa foco DOM nas opções, sem `aria-activedescendant`. Definir o destino ao desativar o gatilho e avaliar leitores de tela continuam exigindo decisões e testes na composição consumidora; um botão desabilitado não recebe foco. O bloqueio ao desativar já cobre os dois modos de montagem.

## Consumo e verificação

Os [seletores de lojas](../api/stores.md#seletores-web) e o [seletor de centros](../../apps/web/src/components/inputs/CostCenterMultiSelect.tsx) coordenam suas cargas e escopo. O [parâmetro de dashboard](../../apps/web/src/features/dashboard-builder/DashboardParameterInput.tsx) usa portal, virtualização, rótulos conhecidos e paginação remota. Preserve essas responsabilidades ao evoluir a composição.

`pnpm test:components` verifica tipos e interações no Chromium com React, MUI e CSS reais. A demonstração compartilha a montagem com o portal isolado, usa apenas estado sintético e tem rede bloqueada nos testes. A prova não certifica leitor de tela, contraste ou o fluxo HTTP de cada consumidor. [Evidência](../validation/2026-11-17-multi-select.md) · [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)

Três cenários da [fixture de estado](../../apps/web/test/components/multi-select-state.fixture.tsx), separada das demonstrações do portal, alteram `disabled` com a busca/menu em uso. Verificam seleção/query preservadas no modo inline e carga, erro e retry no portal virtualizado. O protocolo privado só muda props externas ou conclui I/O sintética; as ações usam cliques/teclas reais. A fixture é excluída do build do produto. [Evidência da desativação](../validation/2026-11-17-multi-select-disabled.md)

Dois cenários do exemplo verificam Enter/Espaço nos lotes e na limpeza. Dois adicionais na mesma fixture de estado exercitam carga, falha/retry e lote remoto por teclado, um inline e outro em portal, com virtualização. Conferem o número de callbacks e a preservação de um ID fora das páginas carregadas. O portal também verifica lote e limpeza por teclado no iframe. Isso verifica o despacho das ações; cancelamento, deduplicação e concorrência continuam com o consumidor. [Evidência das ações](../validation/2026-11-18-multi-select-actions.md)

A navegação do exemplo verifica foco real, seleção por Enter/Espaço, salto de opções desabilitadas e busca só com opção indisponível. Outro cenário separa foco por Tab de hover para impedir seleção da linha errada. Dois cenários da fixture de estado verificam foco até a última das 240 opções, inicialmente fora do DOM, limites de navegação, filtro e lista vazia, inline e portal. Preservam IDs fora da busca e não fazem consultas. [Evidência de foco](../validation/2026-11-18-multi-select-focus.md)

O exemplo verifica Escape a partir da busca, de opção e de botão auxiliar, a busca preservada na reabertura e o foco do clique externo. Três cenários adicionais da fixture verificam seleção única por Enter/Espaço inline/portal e foco escolhido pelo consumidor inline. O portal também verifica a restauração por Escape no iframe. [Evidência de fechamento](../validation/2026-11-18-multi-select-dismiss-focus.md)
