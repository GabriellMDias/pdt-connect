# ADR 0015 — Preservar o escopo das permissões na exclusão de loja

**Estado** Proposta

**Data** 2026-12-19

## Contexto

Uma concessão com `UserPermission.storeId` nulo tem escopo global. A chave estrangeira anterior aplicava `SET NULL` ao excluir uma loja. A exclusão podia ampliar o acesso de um usuário sem uma decisão da administração de permissões.

## Decisão

Usar `ON DELETE RESTRICT` na chave estrangeira de `UserPermission` para `Store`, preservando a nulidade para concessões globais e `ON UPDATE CASCADE` para renumerações. Manter a resposta HTTP `400` das demais dependências restritivas. A revogação de uma concessão continua sendo uma operação autorizada em separado.

## Consequências

O PostgreSQL protege tanto a API quanto outros escritores, inclusive se a concessão e a exclusão forem concorrentes. Uma consulta prévia na API deixaria um intervalo entre a consulta e a exclusão. A remoção em cascata apagaria concessões sem exigir a revisão dos vínculos.

A mudança preserva registros existentes. O [procedimento de atualização](../api/stores.md#exclusão-com-permissões-vinculadas) cobre vínculos inativos e concessões globais históricas. O alcance administrativo dos guards continua na [H-09](../human-actions.md#h-09).
