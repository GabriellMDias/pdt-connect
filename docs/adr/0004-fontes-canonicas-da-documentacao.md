# ADR 0004 — Manter fontes canônicas de documentação e instruções

**Estado** Parcialmente substituída pelo [ADR 0006](0006-documentacao-viva-e-catalogos.md): guias consolidados em `docs/`. As regras de fonte canônica e preservação de conteúdo continuam válidas.

**Data** 2026-11-12

## Contexto

O PDT Connect já tem guias usados para manutenção e operação, documentação local do Mobile e um Dicionário de Dados integrado ao produto. Copiar esses conteúdos em outra árvore exigiria manter versões concorrentes.

## Decisão

Manter os caminhos dos guias, indicar suas áreas responsáveis e usar `docs/` para arquitetura, desenvolvimento, ADRs e acompanhamento da adoção. Usar `AGENTS.md` na raiz e nos apps como fonte das instruções para trabalhar no código. Preservar o schema, os contratos e os guias como fontes das futuras referências de engenharia.

## Consequências

Os índices encaminham à orientação que já existe. Mudanças de comportamento atualizam o guia da área. Uma representação futura, como um portal de engenharia, deverá consumir essas fontes e respeitar a distribuição do produto definida para a etapa correspondente.

Navegação e manutenção estão no [índice de documentação](../README.md).
