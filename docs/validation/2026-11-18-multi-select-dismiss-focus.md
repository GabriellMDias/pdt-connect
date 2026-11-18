# Foco ao fechar o MultiSelect — 2026-11-18

Rodada a partir de `8932225` na `main`, com Node 24.13.0 e pnpm 10.34.9. O [guia canônico](../components/multi-select.md#teclado-foco-e-limites-atuais) registra a restauração ao fechar por Escape ou seleção única no modo inline. O contrato de valores, busca, carga e permissões permanece o mesmo.

O ensaio anterior à correção falhou na seleção única inline: a opção era selecionada e o menu fechava, mas o gatilho não recebia foco. Os outros nove cenários da fixture passaram, incluindo a restauração já existente no portal e o foco explicitamente escolhido pelo consumidor.

A restauração inline só acontece se o foco ainda pertence ao menu e o gatilho está conectado e habilitado. Uma escolha de foco externo em `onChange` prevalece. O clique fora mantém o foco do alvo clicado. O portal continua usando MUI. Não há temporizador, listener adicional ou efeito global de fechamento; a ação descarta o pedido de foco virtual pendente e fecha o menu.

## Prova de comportamento

- Um novo cenário do exemplo vivo fecha com Escape a partir da busca, de opção e de botão auxiliar. Confere retorno ao gatilho, busca preservada na reabertura e foco do clique externo.
- Dois cenários da fixture de estado existente verificam seleção única por Enter e Espaço, retorno ao gatilho e tipo numérico preservado, nos modos inline e portal virtualizados.
- Um terceiro cenário da fixture verifica foco escolhido explicitamente pelo consumidor inline, sem outra seleção ou consulta.
- A demonstração do portal também verifica Escape e retorno ao gatilho dentro do iframe.

Os ensaios usam componentes e CSS PDT reais no Chromium, páginas novas e rede externa/API bloqueada. A fixture apenas recebe novas props sintéticas de seleção única e política de foco, com um botão externo real como destino. Não há protocolo que execute a restauração pelo teste, alteração de handlers ou nova fixture de produto.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| Ensaio focal anterior à correção | Seleção única inline falhou ao esperar foco no gatilho; nove cenários passaram |
| Lint focal do componente e da fixture | Aprovado sem avisos |
| `pnpm test:components` | Tipos e 46 testes aprovados: 41 cenários e cinco agrupadores, sem skips |
| `pnpm docs:generate` | 103 artefatos gerados; alterações apenas na referência de UI Web e seu hash |
| `pnpm validate:foundation` | 103 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos dos exemplos e 108 testes aprovados |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados, incluindo Escape e retorno ao gatilho no iframe |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados; documentação e fixtures fora do produto, com imports internos bloqueados |

São 23 cenários dos oito exemplos vivos e 18 das fixtures privadas existentes. O lint geral mantém o aviso preexistente de dependência de `useCallback` em `useRestExcTop.ts`; o build mantém o aviso de tamanho dos chunks Vite. O lint focal terminou sem avisos. O diff passou em `git diff --check`. Nenhuma CI remota, publicação ou operação de produção foi executada.

## Limites e continuidade

O gatilho desabilitado não pode receber foco; o consumidor define o destino nessa transição. Auditoria com leitores de tela e coordenação/cancelamento de requisições continuam no [plano](../implementation-plan.md#próximos-incrementos-de-documentação). As provas de UI não certificam acessibilidade completa ou contratos HTTP dos consumidores.

API, bancos, apps nativos, dependências, CI e implantação permanecem fora desta mudança. A documentação anterior conserva a evidência histórica de cada rodada; a referência de UI é regenerada dos metadados canônicos.
