# ADR 0011 — Isolar o portal de documentação local do build do produto

**Estado** Proposta

**Data** 2026-11-16

## Contexto

O PDT Connect mantém guias e referências geradas em `docs/`. A navegação no navegador torna essas fontes mais acessíveis à equipe. O Orion registra uma fronteira explícita entre a documentação interna e a distribuição do produto.

## Decisão

Disponibilizar `/docs` em um modo dedicado do Vite, iniciado por `pnpm docs:serve` em loopback. Renderizar o Markdown do checkout com HTML bruto desativado e apresentar os contratos OpenAPI gerados para consulta e download. Manter uma entrada React separada e verificar no build padrão que a entrada e as fontes do portal ficam fora do bundle.

Servir as demonstrações a partir dos exemplos sintéticos registrados no host de teste. O portal seleciona pelo identificador declarado no catálogo. Cada demonstração roda em um iframe de origem opaca com política de conteúdo que bloqueia conexões de rede.

Navegar as tabelas por banco, schema e nome a partir de um índice gerado com o dicionário. As páginas individuais renderizam a seção de cada tabela no Markdown existente, mantendo a mesma descrição e estrutura física.

## Consequências

A equipe pode consultar as fontes versionadas e praticar os exemplos de UI sem iniciar serviços de negócio. Os contratos OpenAPI são de consulta. A definição de público, hospedagem interna e chamadas à API fica na H-02.

[Guia do portal](../living-documentation.md#portal-local) · [Fronteira no Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/adr/0018-isolate-internal-documentation-from-product-distribution.md)
