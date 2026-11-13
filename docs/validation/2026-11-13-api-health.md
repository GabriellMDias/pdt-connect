# Sondas de saúde da API — 2026-11-13

Rodada sobre `ebc6a22` na `main`. O teste monta o controller, o Prisma e a coordenação de backup em Nest com o prefixo HTTP real. PostgreSQL 16 descartável recebe as migrations e usa a role de runtime da fixture. As respostas são verificadas contra os schemas gerados pelo Swagger e contra o corpo mínimo do contrato. [Sondas do Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/reliability/health-checks.md)

| Cenário | Resultado observado |
| --- | --- |
| Backup com lock exclusivo | A coordenação recusou uma nova concessão compartilhada. As duas sondas responderam `200`. |
| Conexões Prisma e de backup encerradas, com login PostgreSQL temporariamente desabilitado | `live` respondeu `200` e `ready` respondeu `503`. Restaurar o login recuperou `ready` e a concessão compartilhada. |
| Consulta pendente, com latência controlada pela fixture | As requisições concorrentes compartilharam uma única consulta. `ready` respondeu `503` após o prazo, e a próxima consulta respondeu `200` depois que a pendência encerrou. |

A perda das conexões na primeira versão do teste expôs um erro não tratado do pool de backup. O handler registra uma mensagem fixa e deixa o driver descartar a conexão inválida. [Documentação do driver](https://node-postgres.com/apis/pool#error)

`pnpm validate:api` aprovou 879 testes em 127 suítes, além dos seis testes do generator Prisma. O único teste removido conferia a instanciação do controller vazio. Os cenários HTTP exercitam o contrato que agora ocupa esse controller. O lint da API registrou 30 avisos e zero erros. O build e o lint focado foram repetidos após o ajuste do pool. `pnpm validate:foundation` conferiu 90 artefatos gerados, os links e 17 testes de documentação e política.

`pnpm validate:integration` aprovou os dez checks em 393 s, com 20 testes HTTP aprovados, incluindo os três cenários das sondas. A fixture PostgreSQL foi removida ao encerrar.

O ensaio inicia os módulos do contrato em isolamento. O consumo por Compose, proxy, monitor externo ou mecanismo de alerta depende da configuração de cada ambiente. [Teste](../../apps/api/test/health.http.cjs) · [Contrato](../operations/api-health.md) · [H-04](../human-actions.md#h-04)
