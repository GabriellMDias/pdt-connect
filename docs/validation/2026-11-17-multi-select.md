# MultiSelect verificável e montagem virtual — 2026-11-17

Rodada a partir de `845d1c5` na `main`, com Node 24.13.0 e pnpm 10.34.9. O oitavo exemplo Web da documentação viva exercita o MultiSelect real em modos local, remoto e único, com estado sintético e nenhuma consulta externa. O catálogo recebe propósito, tipos emitidos, estados, responsabilidades do consumidor e limites de acessibilidade específicos do controle. [Guia](../components/multi-select.md)

O primeiro ensaio reproduziu uma lista sem linhas ao abrir opções já carregadas com `portal` e `virtualized`. O virtualizador via somente a ref inicial nula, anterior à montagem do Popover. A correção mantém o viewport em callback ref com estado, seguindo `ColumnMultiSelectFilter`, para conectar os observadores após a montagem. O contrato público, o cálculo de opções/seleção e a coordenação de dados permanecem com os mesmos responsáveis. A correção funcional está no commit próprio `408fb29`, com a asserção de regressão no consumidor de dashboard.

Os quatro cenários novos conferem seleção local e em lote, IDs emitidos, busca, opção desabilitada, valor ausente das opções, vazio, teclado, modo único, largura de 390 px, portal, 240 opções em duas páginas, DOM virtual limitado, seleção preservada, carga, erro/retry e limite. O teste de execução do dashboard verifica suas duas opções estáticas antes da primeira busca. A demonstração do portal permite selecionar e reinicia o estado após reload.

| Verificação | Resultado local |
| --- | --- |
| `pnpm test:components` | Tipos e 15 cenários aprovados; 16 testes com o agrupador, sem skips |
| `pnpm --filter ./apps/web exec node src/features/dashboard-builder/DashboardExecution.browser-test.cjs` | Aprovado, incluindo as opções antes da primeira busca e os controles de consultas independentes |
| `pnpm docs:generate` | 101 artefatos gerados; oito exemplos tipados no catálogo Web |
| `pnpm validate:foundation` | 101 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos dos exemplos e 108 testes aprovados |
| Navegador e isolamento do build do portal | Cinco jornadas e três testes de isolamento aprovados |

Os testes usam React, MUI, CSS e hit-testing reais. As páginas dos exemplos são novas por cenário e bloqueiam requests de rede. A paginação da demonstração usa somente dados em memória. O teste de dashboard preexistente fornece respostas HTTP sintéticas e não comprova o backend. As primeiras expectativas do teste foram ajustadas para concluir o fechamento do menu antes de acionar controles do simulador e focar a busca antes de Escape após o botão de retry desaparecer.

O primeiro ensaio do portal parou na espera do GridForm, antes do caso novo. O teste passou a colocar cada iframe na área visível antes de aguardar seus estados. A prova focal e as cinco jornadas completas passaram após o ajuste, incluindo interação e reinício do MultiSelect após reload. Nenhuma asserção de interação ou isolamento foi removida.

Permanecem os avisos preexistentes de dependência de hook no lint Web, tamanho de chunks no Vite e `import.meta` no bundle IIFE do ensaio de dashboard. Os checks terminaram sem erros nesses pontos.

Leitor de tela, contraste, foco ativo, desabilitação com menu já aberto e a preservação de seleção nos wrappers de lojas/centros mantêm verificação própria. O guia e o plano distinguem esses limites da correção aplicada. Não houve mudança de framework, dependência, banco, CI ou implantação.
