# Upgrade do PostgreSQL a partir da release v1.1.2 — 2026-11-13

Rodada sobre `e7886c6` na `main`. A release `v1.1.2`, publicada em 2026-02-11 no GitHub, aponta para `f6951f2338c296040a3b52e950fe0dcc329fd88f`. O ensaio aplica as 33 migrations lidas desse commit pelo Prisma do workspace atual em PostgreSQL 16 descartável. A comparação de SQL entre o commit e o checkout ignora apenas diferenças CRLF/LF. [Release v1.1.2](https://github.com/GabriellMDias/pdt-connect/releases/tag/v1.1.2) · [Fluxo de evolução Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/database/release-evolution.md)

| Etapa | Resultado observado |
| --- | --- |
| Aplicação histórica e upgrade no mesmo banco | 33 migrations históricas e 60 posteriores concluídas. Os registros e checksums Prisma das 33 migrations iniciais foram preservados. |
| Dados existentes | Dois usuários, vínculo entre usuário, permissão e loja e quatro linhas de Resultado Mensal preservados. |
| Transformações | Três consolidações criadas pelo backfill, uma por loja e mês. Usuários existentes receberam UUIDs de identidade distintos e os defaults de credencial Mobile. |
| Integridade e reexecução | PostgreSQL recusou identidade duplicada e consolidação repetida. Uma nova execução de `migrate deploy` preservou histórico, identidades e consolidações. |

O ensaio isolado passou com Node 24.13.0, pnpm 10.34.9, Prisma 7.3.0 e PostgreSQL 16.15. `pnpm validate:foundation` aprovou 90 referências, a navegação e os 17 testes de documentação e política.

Na primeira execução de `pnpm validate:integration`, o upgrade passou e o teste de navegador do Designer de Relatórios atingiu o limite de 12 s à espera de **Salvar** ficar habilitado. `pnpm --filter ./apps/web run test:report-builder:browser` passou na execução isolada. A repetição integral aprovou os dez checks em 325 s.

A referência confirma a origem do SQL de teste. A versão efetivamente instalada em cada servidor, os upgrades de SQLite dos APKs em uso, o comportamento dos binários antigos com o schema atual e o rollout operacional requerem evidência dos ambientes correspondentes. [Teste](../../apps/api/test/database-upgrade.test.cjs) · [Evolução da API](../database/README.md#evolução-do-postgresql-da-api) · [H-03](../human-actions.md#h-03)
