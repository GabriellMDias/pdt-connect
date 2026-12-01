# Teclado nas linhas do GridForm — 2026-11-18

Rodada a partir de `be049fb` na `main`, com Node 24.13.0 e pnpm 10.34.9. O [contrato canônico](../components/grid-form.md#exclusão-e-acessibilidade) acrescenta foco por Tab, seleção por Espaço e abertura da edição por Enter pelo gate vigente. A tabela mantém semântica HTML, com nome, instrução associada, estado selecionado e foco visível; clique/duplo clique seguem os fluxos existentes.

Dois cenários no exemplo vivo conferem foco separado de seleção, estado/estilo, abertura sem gravação, linha protegida e modo read-only. Dois na [fixture tipada](../../apps/web/test/components/grid-form-keyboard.fixture.tsx) conferem botões/inputs nativos dentro da linha e 23 registros em paginação, ordenação e busca. A fixture não integra as oito demonstrações do portal e não expõe protocolo no window. O portal seleciona por teclado no iframe do exemplo existente.

Os testes usam React, MUI, CSS PDT e teclado reais, páginas novas por cenário e bloqueio de API/rede externa. A versão anterior falhou porque suas linhas não recebiam foco via Tab; o teste de paginação encontrou zero linhas focalizáveis. O runner não altera tabIndex, não dispara eventos sintéticos de teclado e não modifica componentes para contornar o defeito.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| `pnpm test:components` | Tipos e 31 testes aprovados: 27 cenários e quatro agrupadores, sem skips; inclui nome/descrição da tabela e foco visível |
| Lint focal do GridForm e fixture | Aprovado sem avisos |
| `pnpm docs:generate` | 103 artefatos gerados; apenas os metadados do GridForm e seu hash alteraram referências |
| `pnpm validate:foundation` | 103 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos e 108 testes aprovados |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados; seleção por teclado conferida no iframe do GridForm |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados; fixture/marcador ausentes do produto e import direto bloqueado |

O lint geral mantém o aviso preexistente de dependência de `useCallback` em `useRestExcTop.ts`; o build mantém o aviso de tamanho dos chunks Vite. O diff passou em `git diff --check`, e os links foram conferidos ao finalizar o guia. Não houve alteração do dicionário, dos contratos HTTP ou dos fluxos do backend.

## Limites

A seleção não concede autorização e a abertura do formulário não grava dados. O handler da linha ignora eventos de descendentes, modificadores, IME, repetição e ativação durante carga/confirmação/exclusão; o formulário consumidor continua dono dos campos e do foco inicial. O navegador exercita Ctrl+Enter e controles nativos; composição IME, teclas mantidas e o bloqueio de ativação durante carga foram revisados no código, sem cenários próprios nesta rodada. Foco após abrir o formulário, recarregar ou perder o gate permanece no plano. Não há certificação de leitor de tela, contraste completo ou de todas as células consumidoras.

API, bancos, clientes nativos, dependências, CI e implantação ficaram fora da mudança. As referências de componentes são regeneradas a partir dos metadados existentes; não foi criado outro framework ou catálogo paralelo.
