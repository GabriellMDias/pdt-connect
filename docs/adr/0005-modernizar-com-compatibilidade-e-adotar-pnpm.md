# ADR 0005 — Modernizar com compatibilidade e adotar pnpm

**Estado** Aceita

**Data** 2026-11-12

**Substitui em parte** [ADR 0002](0002-fronteiras-e-entrega-das-aplicacoes.md), na escolha do gerenciador e dos lockfiles.

## Contexto

A fundação usa Orion como referência de engenharia. Os quatro apps instalavam dependências separadamente com npm, e o Docker, os scripts de release e a geração Android dependiam dessa estrutura. O Mobile e o Display usam variantes diferentes de React Native.

## Decisão

Avaliar mudanças de tecnologia pelo benefício concreto e pela compatibilidade com a operação do PDT Connect. Manter a adoção incremental e verificar cada mudança isoladamente. Orion orienta as práticas de engenharia e as tecnologias são escolhidas por este projeto.

Adotar pnpm com um workspace e um lockfile na raiz. Fixar o CLI no manifesto e usar a linha 10 para manter o Node.js 20 da imagem atual. Usar instalação isolada para manter a resolução de React Native e dos módulos nativos por app. Os peers compartilhados do Expo SDK 54 incluem a variante React Native na resolução para manter os módulos nativos no app correto. Cada app continua dono de seu manifesto. A resolução dos ícones do Expo acompanha a versão já instalada no Mobile, evitando duplicação durante o preflight de release. [Workspace](../../pnpm-workspace.yaml)

## Consequências

A instalação congelada passa a servir desenvolvimento, CI e Docker. Os scripts executam no app dono e o build Docker instala API e Web. O versionamento do produto altera os manifestos e o lockfile muda quando mudam as resoluções.

O plano reúne futuras candidatas e os critérios de avaliação. [Configuração local](../development.md#preparar-o-ambiente) · [Plano de modernização](../implementation-plan.md) · [Expo e monorepos](https://docs.expo.dev/guides/monorepos/)
