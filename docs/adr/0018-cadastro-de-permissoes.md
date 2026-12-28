# ADR 0018 — Cadastrar apenas permissões ausentes ao iniciar a API

**Estado** Proposta

**Data** 2026-12-28

## Contexto

Uma versão pode introduzir um novo código de permissão sem mudar o schema do banco. Aplicar apenas as migrations deixava o código fora do catálogo administrativo. O antigo seed completo de permissões podia remover códigos e concessões que já não constavam no JSON.

## Decisão

O [módulo de permissões](../../apps/api/src/config/permissions/permissions.module.ts) completa o catálogo antes de atender requisições, sob a coordenação de backup. O seed de permissões executa a mesma inserção atômica. A restrição única de código resolve a concorrência entre instâncias. Conflitos por outros motivos interrompem a operação.

## Consequências

O artefato da API precisa conter o catálogo e o usuário do banco precisa poder inserir permissões. Os administradores decidem quem terá acesso às funcionalidades novas. Alterar ou remover um código no JSON preserva os registros e vínculos anteriores. Retirar acessos ou mudar o escopo de códigos existentes requer uma decisão separada. [Guia operacional](../operations/versioning.md#releases-com-novas-permissões)
