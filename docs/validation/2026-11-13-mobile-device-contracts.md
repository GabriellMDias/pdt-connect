# Contratos da administração Mobile — 2026-11-13

Rodada sobre `a187f40`, diretamente na `main`. Escopo: documentação viva das sete operações administrativas Mobile e testes do comportamento existente. Serviços, permissões, banco, clientes, frameworks e implantação não foram alterados.

Aplica o [ADR 0007](../adr/0007-contratos-http-e-testes-descartaveis.md), reutilizando a [estratégia de testes Orion na revisão já adotada](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/architecture/testing-strategy.md): contratos explícitos, testes na fronteira real, dados sintéticos e prova de rollback. Jest, Node Test Runner, Puppeteer e Prisma permanecem as ferramentas do PDT.

## Verificações

- OpenAPI: dois domínios determinísticos, gerados com conexões PostgreSQL e abertura de listener proibidas durante o teste. Schemas compilados diretamente por Ajv; nulls, objetos válidos e inválidos exercitados, sem normalização permissiva do contrato.
- `pnpm test:contracts`: dois testes de exportação e 14 cenários HTTP dos dois domínios aprovados (16 testes HTTP contando os agrupadores), sem skips. O novo domínio contribui com oito cenários; todas as respostas exercitadas são verificadas por schema.
- `pnpm validate:foundation`: 90 artefatos atualizados/verificados, 9 testes de documentação e 6 testes de política aprovados.
- `pnpm test:journey:dictionary`: aprovado com componentes, CSS, cliente HTTP, login, serviços e PostgreSQL reais; protege a extração da composição de autenticação compartilhada.
- `pnpm --filter ./apps/web run test:mobile-devices`: seis testes existentes aprovados. São testes de apresentação/contrato estático; não certificam cliques da administração Web no navegador.
- `pnpm validate:api`: aprovado em 427 segundos; build, lint sem escrita com zero erros e 30 avisos herdados, 880 testes unitários aprovados e 21 skips herdados, além dos seis testes do generator aprovados. Nenhum teste foi removido ou ignorado nesta rodada.

## Comportamento preservado e limites

O teste usa usuários comuns, login/JWT, guards, serviço e Prisma reais. Verifica acesso independente por permissão e cobertura de todas as lojas, 404 sem divulgação de dispositivos ocultos, filtros, DTOs, revisão obsoleta, idempotência, bloqueio/autorização e encerramento de credenciais. Uma restrição SQL temporária, instalada apenas pela conexão administradora da fixture, induz falha na auditoria depois da alteração de lojas; a comparação integral do estado confirma rollback, seguida de retry bem-sucedido.

Os POSTs mantêm 200. A revogação legada continua aceitando body ausente; reautorização não emite tokens. Foram corrigidos somente metadados Swagger: propriedades anuláveis, objetos de capacidades e erros agora são explícitos. No OpenAPI 3.0, objetos anuláveis usam `oneOf` com referência e alternativa exclusivamente null, sem tornar a referência inteira permissiva. [Contrato e fontes](../api/mobile-device-administration.md)

A ordem real dos pipes foi verificada: o bootstrap elimina propriedades extras antes do `forbidNonWhitelisted` do controller. A lista de lojas do filtro normaliza e descarta itens inválidos. Essas particularidades permanecem compatíveis e estão registradas para avaliação própria, sem endurecimento funcional nesta entrega. Os testes não certificam todos os conflitos de serialização simultâneos.

A projeção de resposta e a allowlist de auditoria foram verificadas com marcadores sintéticos de credencial em campos técnicos. Isso não garante remoção de segredos digitados em texto livre. Todos os dados, usuários, concessões e tabelas são sintéticos; migrations são aplicadas apenas nos contêineres exclusivos, sem `.env` ou destinos externos.

Não houve teste em coletor/TV, registro ou refresh completo do dispositivo, sync com ERP, deploy, push ou execução remota da CI. A jornada do Dicionário é uma regressão do helper compartilhado de teste; não representa uma jornada Web da administração Mobile. [Plano](../implementation-plan.md) · [Estratégia de validação](../testing.md)
