# Foco das opções do MultiSelect — 2026-11-18

Rodada a partir de `68ede5b` na `main`, com Node 24.13.0 e pnpm 10.34.9. O [guia canônico](../components/multi-select.md#teclado-foco-e-limites-atuais) descreve a navegação por foco DOM e a ativação nativa das opções. A correção usa os botões, React, MUI e TanStack Virtual existentes, sem novas dependências ou mudança no contrato de valores e carga.

Antes, as setas moviam apenas o destaque. Depois de Tab ou de hover, Enter/Espaço podiam selecionar uma opção diferente da focada. O teste antigo aceitava essa divergência; agora exige foco na opção e seleção correspondente. Os dois novos cenários de foco virtual falharam antes da correção ao esperar a última opção receber foco, nos modos inline e portal; os cinco cenários anteriores da fixture passaram.

Setas percorrem opções habilitadas, sem circular. A partir da busca/região, começam na primeira ou última opção conforme a direção. O virtualizador posiciona a janela e a ref da opção entrega o foco após a montagem, sem temporizador. Busca, fechamento ou troca de opções descartam o pedido pendente. Enter/Espaço usam o clique nativo da opção focada; o hover mantém seu efeito visual sem mudar o alvo de teclado.

## Prova de comportamento

- O cenário de teclado do exemplo verifica foco real, seleção por Enter/Espaço, salto de opção desabilitada e busca só com uma opção indisponível.
- Um novo cenário verifica Tab seguido de hover sobre outra opção, com Enter e Espaço atuando na opção focada.
- Dois novos cenários da fixture de estado existente, inline e portal, usam 240 opções e movem o foco até a última, inicialmente fora do DOM. Conferem limite sem circular, retorno à anterior, filtro e vazio sem mudar seleções ausentes da busca.

Os testes executam componentes e CSS PDT reais em Chromium, com página nova por cenário e rede externa/API bloqueada. O protocolo privado apenas fornece props e conclui I/O sintética; navegação e seleção usam teclado e ponteiro reais. Não foi criada outra fixture ou export de produto.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| Ensaio focal anterior à correção | Os dois novos cenários de foco virtual falharam; os cinco anteriores passaram |
| Ensaio focal após a correção | Sete cenários e um agrupador aprovados, sem skips |
| Lint focal do MultiSelect | Aprovado sem avisos |
| `pnpm test:components` | Tipos e 42 testes aprovados: 37 cenários e cinco agrupadores, sem skips |
| `pnpm docs:generate` | 103 artefatos gerados; mudanças restritas à referência de UI Web e seu hash |
| `pnpm validate:foundation` | 103 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos dos exemplos e 108 testes aprovados |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados, incluindo demonstrações no iframe |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados; portal e fixtures fora do produto e imports internos bloqueados |

São 22 cenários dos oito exemplos vivos e 15 das fixtures privadas existentes. O lint geral mantém o aviso preexistente de dependência de `useCallback` em `useRestExcTop.ts`; o build mantém o aviso de tamanho dos chunks Vite. O lint focal terminou sem avisos. O diff passou em `git diff --check`. Nenhuma CI remota, publicação ou operação de produção foi executada.

## Limites e continuidade

Tab percorre os controles montados, inclusive a janela virtual; não visita de uma vez todas as opções fora do DOM. O modo inline não restaura foco explicitamente ao fechar. Restauração ao fechar/desativar, leitores de tela e coordenação de requisições dos consumidores continuam no [plano](../implementation-plan.md#próximos-incrementos-de-documentação). A prova não certifica acessibilidade completa nem o fluxo HTTP de cada consumidor.

API, bancos, apps nativos, dependências, CI e implantação ficam fora desta mudança. A referência de UI é regenerada a partir dos metadados canônicos; evidências anteriores conservam o resultado e os limites da respectiva rodada.
