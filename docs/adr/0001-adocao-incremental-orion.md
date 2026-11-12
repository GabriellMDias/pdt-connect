# ADR 0001 — Adotar práticas Orion incrementalmente

**Estado** Aceita

**Data** 2026-11-12

## Contexto

PDT Connect já opera com quatro aplicações, instalações existentes e procedimentos próprios de release. Orion oferece práticas de engenharia, fontes canônicas, ADRs, instruções de agentes e validação reproduzível. Usar seu projeto de referência como base de execução exigiria substituir partes da stack e revalidar integrações e instalações.

## Decisão

Usar Orion como referência de práticas dentro do repositório existente. Começar com instruções, documentação e decisões. Implementar as demais capacidades em etapas revisadas, conforme o [plano](../implementation-plan.md).

## Consequências

A adoção inicial ocorre em Markdown e preserva a topologia atual. Cada etapa futura precisa verificar como aplicar a prática aos contratos, ferramentas e guias reais do PDT Connect. Novas decisões de tecnologia ou operação seguem revisão própria.

A revisão de referência fica registrada para comparações futuras. [Orion em `6fe8aa8`](https://github.com/GabriellMDias/Orion/tree/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75)
