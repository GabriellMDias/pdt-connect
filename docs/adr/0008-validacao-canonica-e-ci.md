# ADR 0008 — Executar a mesma validação localmente e na CI

**Estado** Aceita

**Data** 2026-11-13

## Contexto

O PDT Connect já possui checks para os quatro apps e contratos com fixtures descartáveis. Esses comandos ainda precisavam ser combinados manualmente. O plano prevê CI após essa base reproduzível; não existiam workflows de Actions no checkout. A primeira CI precisa preservar frameworks, runtime de produção e fluxos de release.

## Decisão

Definir `pnpm validate` e perfis por capacidade em um registro do repositório. A CI executa os mesmos comandos, sem implementar regras de produto no YAML. Usar Node 24.13.0 para ferramentas, mantendo um perfil explícito de builds API/Web sob Node 20. Preservar o pnpm e o lockfile existentes.

Separar jobs de validação dos apps, integração e compatibilidade do runtime. Adotar gate final que rejeita capacidades primárias ausentes, ignoradas, canceladas ou com falha. Usar Actions fixadas por SHA, token somente leitura, credenciais não persistidas e instalação congelada. Preparar revisão de dependências opt-in, condicionada à disponibilidade e decisão do mantenedor.

Corrigir a base Web com alterações de tipos apagadas pelo compilador e separação dos helpers puros/contexto dos exports React. Manter o corpo do formatador de bytes, os cálculos, mensagens e autorização. Remover apenas a exigência de um identificador físico SQL no texto-fonte de um componente Web; os asserts existentes de parâmetros e permissões permanecem. Não desabilitar regras de lint.

## Consequências

Uma falha pode ser reproduzida pelo perfil correspondente. Windows aceita tanto o CLI JavaScript quanto o executável nativo do pnpm, sem interpolação de shell. Globs de testes Mobile são repassados literalmente ao runner, preservando descoberta recursiva no Linux.

O pipeline preparado não configura proteção da branch nem automatiza deploy, merge, atualização de dependências ou publicação. A [H-01](../human-actions.md#h-01) registra a execução remota e a configuração da regra no GitHub. Resultados locais, análise de workflow e execução no GitHub são evidências distintas.

[Comandos e limites](../ci.md) · [Plano](../implementation-plan.md) · [Ações humanas](../human-actions.md)
