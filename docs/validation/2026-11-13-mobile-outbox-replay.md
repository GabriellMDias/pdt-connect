# Reenvio da outbox Mobile após perda de resposta — 2026-11-13

Rodada sobre `a2c8873` na `main`. O ensaio de Balanço usa um socket HTTP real para verificar a perda da resposta após a confirmação da escrita. A engine Mobile e a API usam seus próprios bancos descartáveis e as migrations versionadas. [Estratégia de testes Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/architecture/testing-strategy.md)

| Etapa | Verificação |
| --- | --- |
| Requisição sem token | O endpoint responde HTTP 401. |
| Primeiro envio autenticado | O controller resolve o autor e a loja. O ERP registra quantidade 2 e um recibo `processed`. A conexão cai antes de o Mobile receber o ACK. |
| Reabertura do SQLite | O mesmo job e payload são recuperados do disco. A outbox conserva uma falha temporária sem recibo local. O retry segue o horário gravado pelo aplicativo. |
| Reenvio | O cliente envia o mesmo envelope e grava `duplicate` com o recibo original. O job atinge 100% e o efeito no ERP continua sendo um único lançamento. |

O teste roda `executePersistedTransmissionJob`, os repositories, o cliente Axios e o controller real. A fixture adapta a interface Expo SQLite a `node:sqlite`, fornece a credencial sintética assinada e sinaliza rede disponível. A homologação em coletor cobre a renovação de credenciais, o worker nativo e a retomada pelo sistema operacional. O ERP do ensaio contém os dados mínimos para Balanço. [Teste](../../apps/api/test/mobile-sync.postgres.spec.ts) · [Fixture Mobile](../../apps/mobile/test/transmission-client.cjs) · [Roteiro em aparelho](../applications/mobile/background-transmission.md#roteiro-de-aparelho-real)

Com Node 24.13.0 e pnpm 10.34.9, `pnpm validate:mobile` aprovou o typecheck, os 215 testes Mobile e os nove testes dos scripts Android. O lint manteve um aviso de import `Card` sem uso na tela de itens da NF Entrada. `pnpm validate:display` aprovou o typecheck, 106 testes, quatro cenários de continuidade e três testes de release. O lint do teste API passou e `pnpm validate:foundation` conferiu 90 artefatos, os links e 17 testes de documentação e política.

`pnpm validate:integration` aprovou os nove checks em 318 s. A suíte Mobile com PostgreSQL executou 24 testes, todos aprovados. O ensaio fechou o servidor HTTP e o SQLite, e as fixtures descartáveis foram removidas.
