# ADR 0011 — Servir a documentação no desenvolvimento Web e isolá-la do build do produto

**Estado** Aceita

**Data** 2026-11-16 · revisada e aceita em 2026-12-21

## Contexto

O PDT Connect mantém guias e referências geradas em `docs/`. O piloto exigia iniciar outro servidor para consultar essas fontes. Na [revisão 7b92e4b do Orion](https://github.com/GabriellMDias/Orion/blob/7b92e4bf338d8c38e4a4b89a4f5db6853e59c7f7/apps/web/scripts/documentation-build.ts), a documentação é habilitada no desenvolvimento e excluída do build padrão.

## Decisão

Servir `/docs` no mesmo Vite de `pnpm run dev:web`, com acesso restrito a loopback. Preservar a navegação do produto em `/` e o proxy em `/api`. Ao alterar um guia, recarregar apenas as abas do portal para preservar a edição em curso na aplicação. Manter `pnpm docs:serve` como alternativa para executar somente o portal.

Usar uma entrada React separada e verificar que o build de produção exclui o portal, suas referências e os exemplos sintéticos. O preview do build também mantém o portal desabilitado. Renderizar o Markdown do checkout com HTML bruto desativado e apresentar os contratos OpenAPI gerados para consulta e download.

Servir as demonstrações a partir dos exemplos sintéticos registrados no host de teste. O portal seleciona pelo identificador declarado no catálogo. Cada demonstração roda em um iframe de origem opaca com política de conteúdo que bloqueia conexões de rede.

Navegar as tabelas por banco, schema e nome a partir de um índice gerado com o dicionário. As páginas individuais renderizam a seção de cada tabela no Markdown existente, mantendo a mesma descrição e estrutura física.

## Consequências

A equipe pode consultar as fontes versionadas e testar os exemplos de UI durante o desenvolvimento Web, mesmo com a API desligada. Os contratos OpenAPI são de consulta. A definição de público, hospedagem interna e chamadas à API fica na [H-02](../human-actions.md#h-02).

[Guia do portal](../living-documentation.md#portal-local) · [Fronteira no Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/adr/0018-isolate-internal-documentation-from-product-distribution.md)
