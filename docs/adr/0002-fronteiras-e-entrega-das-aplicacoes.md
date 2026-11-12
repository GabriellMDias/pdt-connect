# ADR 0002 — Manter as fronteiras e a entrega dos quatro apps

**Estado** Aceita. A escolha do gerenciador e dos lockfiles foi substituída pelo [ADR 0005](0005-modernizar-com-compatibilidade-e-adotar-pnpm.md).

**Data** 2026-11-12

## Contexto

A API concentra regras e integrações. A Web usa a API na mesma origem e sua entrega está integrada ao build da imagem. Mobile e Display têm requisitos de hardware, configuração nativa, dependências e ciclos Android próprios.

## Decisão

Manter NestJS e Prisma na API, React e Vite na Web, Expo e React Native no Mobile e Expo com React Native TV no Display. Manter os lockfiles npm por app, os clientes integrados via HTTP, a Web distribuída pela API e as APKs separadas. Usar os mecanismos de build e distribuição registrados nos [guias de operação](../../guides/README.md#operação-e-releases).

## Consequências

A entrega da Web continua acompanhando a imagem da API. Mudanças de contrato devem considerar os clientes Android já instalados. Reuso entre áreas exige responsabilidade compartilhada e verificação nos consumidores afetados.
