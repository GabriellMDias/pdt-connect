# Foco e teclado da confirmação — 2026-11-17

Rodada a partir de `f7c906e` na `main`, com Node 24.13.0 e pnpm 10.34.9. `ConfirmDialog` reutiliza o Dialog MUI já adotado na Web. Mantém título, mensagem, textos das ações, callbacks, cores e superfícies PDT; adiciona margem de 16 px em telas estreitas e altura limitada à viewport. `IconButton` passa a encaminhar o atributo nativo opcional `autoFocus`, usado no cancelamento. [Guia canônico](../components/grid-form.md#exclusão-e-acessibilidade)

A confirmação tem nome e descrição associados e semântica modal. O foco inicial fica em Cancelar; Enter nesse estado cancela sem chamar a exclusão. Tab e Shift+Tab permanecem nas ações, Escape/backdrop cancelam, e o MUI restaura o foco à origem quando ela permanece montada. A autorização, o estado pendente e os efeitos da operação continuam pertencendo ao consumidor/API.

O exemplo GridForm existente recebe dois cenários, elevando a suíte a 17 cenários e 18 testes com o agrupador. Os testes anteriores de cancelamento, exclusão recusada e concluída passam a localizar o diálogo por papel/nome e continuam verificando as linhas e os efeitos. O portal também cancela a confirmação por Escape no iframe, sem perder o registro sintético.

| Verificação | Resultado local |
| --- | --- |
| `pnpm test:components` | Tipos e 18 testes aprovados, sem skips |
| Lint focal de `primitives.tsx` | Aprovado sem avisos |
| `pnpm docs:generate` | 101 artefatos gerados; catálogo e tipos de IconButton atualizados |
| `pnpm validate:foundation` | 101 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos dos exemplos e 108 testes aprovados |
| Navegador e isolamento do build da documentação | Cinco testes do portal e três de isolamento aprovados |

A prova usa React, MUI e CSS reais, com cliques, árvore de acessibilidade, foco DOM e teclado no Chromium. Confere tema claro/escuro e largura de 390 px. Os callbacks e registros são sintéticos, sem rede ou banco. As fontes de GridForm, Consumo e API, os clientes nativos, a infraestrutura e o lockfile permanecem iguais à base. Não houve alteração de frameworks, dependências, schema, CI ou implantação.

O lint Web mantém o aviso preexistente de dependência de `useCallback`, e o build mantém o aviso de tamanho de chunks Vite. Ambos passaram sem erros; o lint focal não apresentou avisos.

A confirmação também é consumida pelo estorno do Consumo; seu contrato e esse fluxo de negócio permanecem iguais, mas a operação real de estoque não foi executada. A prova não certifica leitores de tela, contraste completo, seleção de linhas por teclado, restauração após remover a origem ou coordenação de callbacks pendentes. O plano registra esses trabalhos separadamente.
