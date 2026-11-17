# Coordenação da exclusão do GridForm — 2026-11-17

Rodada a partir de `0dbf0be` na `main`, com Node 24.13.0 e pnpm 10.34.9. O GridForm fixa linha/chave ao abrir a confirmação, avalia o gate atual antes de chamar `deleteItem` e mantém bloqueio por instância até o callback e a recarga terminarem. `ConfirmDialog` recebe `busy` opcional, com default `false`, anuncia processamento e bloqueia ações/Escape/backdrop. [Guia canônico](../components/grid-form.md#exclusão-e-acessibilidade)

A fixture de exclusão é separada dos oito exemplos vivos. Usa GridForm, ConfirmDialog, React, MUI e CSS reais, duas linhas sintéticas e callbacks cuja conclusão pertence ao runner. O controlador privado de teste altera a prop do gate ou resolve/rejeita Promises; não aciona controles da interface por JavaScript. Cada cenário abre uma página nova e bloqueia API/rede externa.

Os três cenários conferem uma única chamada com repetição de clique/Enter, bloqueio de cancelamento/Escape/backdrop, proteção também durante a recarga, preservação após rejeição e nova tentativa explícita. Uma função `canDelete` que captura a prop de acesso é trocada depois da abertura: o callback não é executado com o gate revogado, e uma confirmação posterior permitida conclui a operação. O alvo continua sendo a chave originalmente confirmada.

| Verificação | Resultado local |
| --- | --- |
| `pnpm test:components` | Tipos e 22 testes aprovados; 20 cenários e dois agrupadores, sem skips |
| Lint focal dos componentes e fixture | Aprovado sem avisos |
| `pnpm docs:generate` | 101 artefatos; contrato busy e metadados dos componentes atualizados |
| `pnpm validate:foundation` | 101 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos dos exemplos/fixture e 108 testes aprovados |
| Navegador e isolamento do build do portal | Cinco testes do portal e três de isolamento aprovados; fixture/controlador ausentes do produto e import direto bloqueado |

O lint inicial pediu export explícito do componente da fixture para a regra de Fast Refresh; a fixture passou a exportá-lo, sem desativar a regra. O ensaio não usa temporizadores para presumir término nem modifica os controles para permitir cliques enquanto desabilitados.

O lint geral mantém o aviso preexistente de dependência de `useCallback`; o build mantém o aviso de tamanho de chunks Vite. O lint focal terminou sem avisos.

A proteção é de interface, por instância montada. Não define política de acesso no backend, não garante processamento único após reload/outra aba e não recupera um efeito já confirmado no servidor. Foco após recarga/perda do gate e navegação de linhas por teclado permanecem no plano. O Consumo mantém seu fluxo e o default sem `busy`; não foi executado estorno real. API, bancos, clientes nativos, dependências, CI e implantação ficam fora da mudança.
