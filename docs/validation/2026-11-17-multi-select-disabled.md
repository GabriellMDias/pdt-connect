# Desativação do MultiSelect com menu aberto — 2026-11-17

Rodada a partir de `645909a` na `main`, com Node 24.13.0 e pnpm 10.34.9. O [contrato canônico](../components/multi-select.md#contrato-controlado) agora fecha os menus inline e portal quando `disabled` passa a `true`. A renderização, os controles e os handlers bloqueiam novas ações, inclusive durante a saída do Popover. Reabilitar exige nova abertura, sem limpar a seleção ou a busca.

A [fixture tipada](../../apps/web/test/components/multi-select-state.fixture.tsx) monta o componente, React, MUI, TanStack Virtual e CSS reais com opções sintéticas. O protocolo privado apenas muda props externas e conclui/recusa I/O sintética; seleção, busca, abertura e retry usam cliques/teclas reais. Cada cenário recebe uma página nova, com API/rede externa bloqueada. Os três cenários reproduziram o menu ainda aberto antes da correção.

Os cenários verificam preservação de tipos/valores e query local no modo inline; fechamento do portal durante carga, conclusão tardia com 240 opções e reabertura explícita; falha recebida enquanto desabilitado e retry explícito após reabrir. `onOpenChange` acompanha a abertura efetiva. Os oito exemplos do portal continuam separados desta fixture.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| `pnpm test:components` | Tipos e 26 testes aprovados: 23 cenários e três agrupadores, sem skips |
| Lint focal do MultiSelect e fixture | Aprovado sem avisos |
| `pnpm docs:generate` | 101 artefatos gerados a partir das fontes/metadados |
| `pnpm validate:foundation` | 101 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos e 108 testes aprovados |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados; navegação e os oito exemplos do portal preservados |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados; fixture/protocolo ausentes do produto e import direto bloqueado |

O lint geral mantém o aviso preexistente de dependência de `useCallback` em `useRestExcTop.ts`; o build mantém o aviso de tamanho dos chunks Vite. O lint focal terminou sem avisos. O diff passou em `git diff --check`; as referências geradas mudaram apenas nos metadados Web e no hash correspondente.

## Limites

A prop não cancela requisições nem rejeita respostas antigas; isso continua com o consumidor. O ensaio usa I/O sintética e não comprova o cancelamento ou a recuperação HTTP de seletores de lojas/centros e parâmetros de dashboards. Autorização permanece na API. Foco ativo, leitor de tela, foco após desativação e coordenação de retry continuam no plano. API, bancos, apps nativos, dependências, CI e implantação ficam fora desta mudança.
