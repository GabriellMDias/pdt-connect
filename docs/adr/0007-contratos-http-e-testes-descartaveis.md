# ADR 0007 — Validar contratos HTTP em infraestrutura descartável

**Estado** Aceita

**Data** 2026-11-12

## Contexto

As referências estáticas da API descrevem declarações, mas não comprovam validação, autorização, serialização ou atomicidade. O teste E2E herdado iniciava AppModule e esperava um `Hello World` que não representa o sistema atual. Existem hooks de integração e agendamento que não devem ser executados contra o ambiente do desenvolvedor por um teste genérico.

## Decisão

Começar pelo Dicionário de Dados: documentar o contrato com decorators Swagger e DTOs do próprio Nest, sem trocar o framework ou impor o stack Orion. Exportar o OpenAPI deste domínio em contexto de reflexão isolado, com providers de negócio substituídos por valores inertes, sem inicialização, hooks, porta ou conexão. Preservar o prefixo, validação e serialização mediante uma configuração compartilhada com o bootstrap de produção. Preservar os status existentes, inclusive 201 dos POSTs de prévia e sincronização.

Verificar as respostas HTTP reais contra os schemas exportados com Ajv e formatos. Ajv 8.17.1 e ajv-formats 3.0.1, já presentes no lockfile, passam a dependências diretas de desenvolvimento da API. Não há alteração de dependências de runtime nem atualização dos transitivos.

Usar uma fixture PostgreSQL 16 criada pelo próprio teste, migrations aplicadas pelo Prisma CLI e roles separadas para migration, runtime e leitura. Instanciar explicitamente apenas os controllers, serviços e guards reais do fluxo. A jornada de navegador usa os componentes, CSS e cliente HTTP reais sobre a mesma infraestrutura; o encaminhamento Node mantém o transporte restrito à fixture em ambientes Chromium com loopback bloqueado.

Remover scaffolds que apenas verificavam a existência de classes, sem introduzir mocks cerimoniais para fazê-los passar. Manter visíveis as lacunas de cenários dos seus domínios e os skips herdados. Não excluir testes de comportamento para obter uma suíte verde.

## Consequências

O primeiro contrato de domínio torna-se verificável sem credenciais externas. Testes persistentes exigem Docker e a jornada exige Chromium; ausência é uma falha explícita de pré-requisito. Bancos, schemas, usuários e concessões de ambientes existentes ficam fora desses comandos.

O OpenAPI exportado cobre as 14 operações do Dicionário e não representa toda a API. Os demais domínios evoluem gradualmente. A jornada prova o fluxo dos componentes da feature, sem certificar o shell completo, conectividade TCP direta do Chromium, upgrades de aparelhos ou produção. Nenhuma CI ou publicação é configurada por esta decisão.

Referência: [estratégia de testes do Orion](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/architecture/testing-strategy.md). [Como executar e avaliar os testes](../testing.md).
