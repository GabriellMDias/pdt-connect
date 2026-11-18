# Foco na abertura do formulário GridForm — 2026-11-18

Rodada a partir de `471d039` na `main`, com Node 24.13.0 e pnpm 10.34.9. O [contrato canônico](../components/grid-form.md#formulário-e-permissões) acrescenta uma região de formulário nomeada e foco de fallback após abertura por ação do usuário. Preserva autofocus do consumidor e foco já movido para outro controle. A montagem com `initialMode=form` não solicita esse fallback.

A [fixture tipada](../../apps/web/test/components/grid-form-focus.fixture.tsx) usa React, GridForm e CSS reais, com dados em memória e contadores de foco/mutação. Três cenários verificam criar/editar com foco na região e Tab no primeiro campo; prioridade de autofocus e foco externo definido em layout effect pelo consumidor; montagem direta preservando o foco externo. O exemplo vivo verifica Enter na linha seguido de região/campo; o portal verifica a criação dentro do iframe.

O primeiro ensaio não encontrou a região nomeada na implementação anterior. Os testes usam cliques/teclas reais, páginas novas, sem API ou rede externa. Não chamam o efeito de foco do GridForm nem adicionam tabIndex para fazer o teste passar. A fixture fica fora das oito demonstrações do portal e do artefato de produto.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| `pnpm test:components` | Tipos e 39 testes aprovados: 34 cenários e cinco agrupadores, sem skips |
| Lint focal do GridForm e fixture | Aprovado sem avisos |
| `pnpm docs:generate` | 103 artefatos gerados; apenas os metadados do GridForm e seu hash alteraram referências |
| `pnpm validate:foundation` | 103 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos dos exemplos e 108 testes aprovados |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados; criação com foco na região e Tab no campo conferida no iframe |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados; fixture/marcador ausentes do produto e import direto bloqueado |

O lint geral mantém o aviso preexistente de dependência de `useCallback` em `useRestExcTop.ts`; o build mantém o aviso de tamanho dos chunks Vite. O lint focal terminou sem avisos. O diff passou em `git diff --check`, com links conferidos ao finalizar os guias.

## Limites

O fallback opera somente na transição pedida para formulário e usa a origem capturada e a região da própria instância. Não impõe foco a campos assíncronos, não substitui a política do consumidor e não repete foco a cada render. Foco na volta à grade por cancelar/gravar, após recarga ou perda do gate continua no plano. A prova não certifica leitores de tela ou todas as composições de formulários do produto.

API, bancos, apps nativos, dependências, CI, regras de negócio e implantação permanecem fora desta mudança.
