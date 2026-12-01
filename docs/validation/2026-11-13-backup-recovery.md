# Ensaio de recuperação de backup — 2026-11-13

Rodada sobre `abf26d3` na `main`. O ensaio usa migrations versionadas, PostgreSQL 16 descartável e arquivos sintéticos. A integração agora exige a execução do teste com Docker. [Estratégia de testes Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/architecture/testing-strategy.md)

| Cenário | Resultado observado |
| --- | --- |
| Dois serviços em sessões independentes | O PostgreSQL registrou o backup aguardando o escritor. Novos escritores foram recusados durante a espera e a manutenção. A falha sintética liberou a manutenção, e a promoção de uma concessão compartilhada funcionou. |
| Pacote criptografado restaurado em outro banco | Histórico e checksums das migrations, dados relacionados, sequência e restrição de chave estrangeira preservados. A consulta de uso mediu o banco recuperado. |
| Sete domínios de arquivos e configuração sintética | Hashes preservados nos caminhos recuperados, incluindo APKs do Mobile e Display e configuração de servidor para aplicação manual. O layout centralizado registrou estado `complete`. |
| Chave incorreta e banco já populado | O CLI recusou ambos antes de acionar `pg_restore`. A tentativa com chave incorreta removeu o diretório criado para extração. |

O teste chama a entrada do CLI no processo do Node e encaminha a execução de `pg_restore` ao contêiner da fixture. Os argumentos de transação e destino são verificados e o dump binário é entregue pela entrada padrão. `pg_dump`, `pg_restore`, criptografia, extração, preparação dos arquivos e consultas usam as implementações reais. O pacote é montado com dados sintéticos e o mesmo formato criptografado do produto. [Suíte](../../apps/api/test/backup-recovery.integration.test.cjs) · [pg_dump](https://www.postgresql.org/docs/16/app-pgdump.html) · [pg_restore](https://www.postgresql.org/docs/16/app-pgrestore.html)

Validação local com Node 24.13.0, pnpm 10.34.9 e PostgreSQL 16.15 no Docker Desktop. `pnpm validate:integration` aprovou os nove checks em 320 s, incluindo os dois cenários de backup, sem skips. `pnpm --filter ./apps/api run test:backup` aprovou 102 testes em 10 suítes. `pnpm validate:foundation` conferiu 90 artefatos, os links, 11 testes de documentação e seis de política.

O ensaio operacional com uma cópia autorizada cobre as permissões e extensões do destino, a coleta pelo job, o Drive e a verificação funcional da aplicação após a troca. [Procedimento de recuperação](../operations/backup-restore.md#recuperação-em-outro-servidor) · [H-03](../human-actions.md#h-03)
