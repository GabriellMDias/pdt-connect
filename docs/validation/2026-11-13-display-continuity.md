# Continuidade local do PDT Display — 2026-11-13

Rodada sobre `3921902` na `main`. A suíte liga o cliente HTTP e o serviço de sincronização à persistência e à decisão do player. Aplica a prática Orion de exercitar falhas na fronteira em que elas afetam a operação. [Estratégia de testes Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/architecture/testing-strategy.md)

| Cenário | Resultado observado |
| --- | --- |
| Falha da imagem de produto depois do download de mídia | Programação, arquivo e preços ACTIVE preservados. A reabertura usa os dados gravados e o retry baixa só a imagem pendente. A seleção atual permanece elegível. |
| API indisponível, revisão antiga, manifesto de outra TV e mídia com hash divergente | A revisão válida continua disponível e nenhuma revisão inválida é publicada ao player. |
| Falha SQL depois da exclusão da revisão anterior, durante a promoção | O rollback restaura as linhas anteriores. A reabertura lê o mesmo snapshot e o retry promove o novo após remover a falha sintética. |
| Revisão intencionalmente vazia | O player recebe uma revisão que leva ao estado ocioso. O arquivo anterior permanece até o fim da referência na telemetria, quando uma nova sincronização o remove. |

Os testes rodaram com Node 24.13.0, servidor HTTP sintético em porta de loopback, arquivos temporários e SQLite em disco. O cenário de reabertura fecha a conexão e recarrega os módulos sobre o mesmo diretório. A falha na promoção vem de um trigger criado no SQLite descartável. [Suíte](../../apps/pdt-display/test/content-continuity.test.cjs)

O perfil `pnpm validate:display` aprovou o typecheck, os 106 testes existentes, os quatro cenários de continuidade e os três testes dos scripts de release. O perfil `pnpm validate:foundation` conferiu os 90 artefatos gerados, os links, os 11 testes de documentação e os seis testes de política da CI. `pnpm docs:postgres16` confirmou a paridade estrutural do catálogo com 125 tabelas e 1.362 colunas, usando PostgreSQL 16 descartável e os inicializadores SQLite.

A prova local cobre sincronização e persistência em Node. A homologação de reprodução e encerramento do processo em Android TV permanece na H-03. [Guia](../applications/display/content-continuity.md) · [Plano](../implementation-plan.md)
