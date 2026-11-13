# Confiabilidade da transmissão Mobile — 2026-11-13

Rodada sobre `75d43b7`, diretamente na `main`, aplicando a estratégia do [ADR 0007](../adr/0007-contratos-http-e-testes-descartaveis.md) e a [referência Orion já adotada](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/architecture/testing-strategy.md). Não houve mudança de regra de negócio, schema, dependências, clientes ou implantação.

## Verificações

- `pnpm test:mobile-sync:postgres`: **23 aprovados, zero skips**, incluindo os 21 casos preservados e dois novos de isolamento/DDL e repetição do bootstrap. A execução final, com observação de locks e conferência do destino antes de reset, passou em 138 segundos.
- `pnpm validate:api`: **880 testes aprovados, zero skips**, 128 suítes; build, lint sem escrita e seis testes do generator aprovados. Permanecem 30 avisos de lint herdados, sem erros. Perfil concluído em 550 segundos.
- `pnpm test:contracts`: duas exportações OpenAPI e 14 cenários HTTP aprovados (16 testes HTTP contando agrupadores), protegendo os consumidores anteriores do helper PostgreSQL.
- `pnpm docs:generate`: 90 artefatos. `pnpm validate:foundation`: referências/links, 11 testes de documentação e seis de política aprovados, em 51 segundos.
- Execução local com Node 24 e heap de 4 GiB, orçamento já usado pelos perfis canônicos. Nenhuma alteração de dependência ou lockfile.

## Fronteira exercitada

O helper cria um contêiner exclusivo, aplica migrations no banco PDT e cria um segundo banco ERP sintético no mesmo servidor. A identidade é conferida na criação e antes de cada reset; os nomes derivam da fixture e não aceitam URLs. Resets e DDL ficam no ERP descartável. A role de execução recebe DML nos schemas usados, sem CREATE em public/pdtconnect, ambos verificados; concessões de Quebra/Perda são lidas por Prisma real no PDT, substituindo o stub anterior. Após os checks, não restaram contêineres dessas fixtures.

Os recibos são criados pelo `PdtConnectBootstrapService` real. A cópia manual anterior declarava `receipt_id UUID`; a fonte de produção e o dicionário usam TEXT. A repetição do bootstrap preserva o recibo confirmado. As esperas de concorrência observam conexões/locks do PostgreSQL, com prazo limitado e liberação de barreiras/conexões em `finally`.

Foram preservadas as asserções de soma algébrica, deduplicação, rollback e recusa de lançamentos. A suíte cobre Balanço, movimentos/Troca, Nota de Saída e Quebra/Perda com dados sintéticos. Doubles permanecem nos pontos explícitos de controle de barreira/falha e em resolvers fora de alguns cenários; não há mocks para o motor SQL, índice único ou transações.

Os metadados do dicionário de recibos agora distinguem IDs, hash, resultado do processor/ACK e ausência de campos; mensagem de erro é classificada como restrita. São metadados de engenharia e não alteram a curadoria do dicionário administrativo, dados ou DDL.

Não comprova HTTP/dispositivo, SQLite/outbox, segundo plano Android/iOS, todas as tabelas do ERP, upgrades de versões existentes ou restauração. O caso de resposta perdida descarta o retorno do serviço após commit e reenvia o mesmo evento; não derruba transporte TCP. Não houve acesso a banco existente, push, CI remota ou deploy. [Guia canônico](../applications/mobile/background-transmission.md#recibos-e-efeitos-na-api) · [Plano](../implementation-plan.md)
