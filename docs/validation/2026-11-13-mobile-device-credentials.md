# Credenciais de dispositivo Mobile — 2026-11-13

Rodada sobre `f8d6c16` na `main`. O OpenAPI das cinco operações do controller agora é gerado por reflexão isolada, e as respostas são verificadas no HTTP real. O ensaio aplica migrations em PostgreSQL 16 descartável e usa Prisma, login de operador, guards e JWT do produto. [Estratégia de testes Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/architecture/testing-strategy.md)

| Cenário | Resultado observado |
| --- | --- |
| Provisionamento pelo operador | Login e permissão exigidos. A concessão por loja limita opções e provisionamento. |
| Registro público | UUID, tamanho do binding, lojas ativas e versão mínima validados. A omissão de lojas seleciona as lojas ativas existentes. |
| Reemissão | Dispositivo, binding, chave verificadora e lojas preservados. `tokenVersion` incrementado e credenciais anteriores invalidadas. |
| Metadados da instalação | JWT de dispositivo atualiza o nome. Repetir o nome retorna `changed=false` e preserva a data. JWT de operador, expirado ou inválido é recusado. |
| Binding divergente e estados administrativos | Registro recusado e auditado para binding divergente, dispositivo bloqueado e revogado. |
| Rotação e reuso | Sucessor ligado à mesma família. Reusar o token antigo bloqueia o dispositivo e revoga a família, incluindo o JWT já emitido. |
| Rotação simultânea | O teste observa os dois pedidos bloqueados na mesma linha no PostgreSQL antes de liberar a escrita. As respostas são um `201` e um `401`, com um sucessor e um evento de reuso. O dispositivo bloqueado recusa o JWT emitido pela requisição vencedora. |
| Expiração e persistência | Refresh expirado revogado. HMACs no banco e ausência de binding, refresh, JWT e chave verificadora em texto puro nas tabelas e na auditoria consultadas. |
| Configurações públicas | Rate limit retorna `429`. Registro desabilitado e limite de dispositivos ativos retornam os códigos previstos com `503`. |

A suíte usa nove cenários, com verificações relacionadas agrupadas. O OpenAPI registra os `201` existentes e os erros atuais. No ramo que perde a disputa de rotação, o serviço pode retornar mensagem de reuso sem `code`; a descrição conserva essa forma de resposta. [Suíte HTTP](../../apps/api/test/mobile-device-credential.http.cjs) · [Teste da exportação](../../apps/api/test/mobile-device-credential-openapi.test.cjs)

A observação da disputa consulta `pg_blocking_pids` e atualiza o snapshot de estatísticas entre consultas dentro da transação que mantém o lock. A fixture libera a transação e aguarda os pedidos pendentes em `finally`. [Estatísticas do PostgreSQL 16](https://www.postgresql.org/docs/16/monitoring-stats.html#MONITORING-STATS-VIEWS)

Com Node 24.13.0 e pnpm 10.34.9, o build e o lint focado da API passaram. Os 27 testes unitários dos quatro arquivos de credenciais passaram. O Jest registrou um aviso sobre trabalho assíncrono no encerramento dessa execução. O perfil de fundação aprovou 91 artefatos gerados, os links e 17 testes de documentação e política.

`pnpm validate:integration` aprovou os dez checks em 351 s, com três testes de exportação OpenAPI e 30 testes HTTP contando os agrupadores. Depois de acrescentar a observação explícita dos locks e a lista de campos permitidos na emissão, os nove cenários de credenciais passaram novamente na execução focada. As fixtures PostgreSQL foram removidas ao encerrar.

O teste cobre o ciclo no servidor e o endpoint protegido de metadados. O provisionamento e a renovação pelo aplicativo, o SecureStore e a execução do worker seguem o roteiro de aparelho. [Contrato canônico](../api/mobile-device-credentials.md) · [Homologação](../applications/mobile/device-authentication.md#teste-em-aparelho-real)
