# Contratos da API

A API NestJS atende sob `/api`. O Swagger interativo existente fica em `/api-docs`, protegido pela configuração `SWAGGER_USER`/`SWAGGER_PASSWORD` da instância. Não publicar credenciais ou desativar essa proteção para documentar endpoints.

O [inventário gerado](../references/api/README.md) liga cada rota declarada ao controller, método, parâmetros, decorators de autorização e metadados Swagger. O [catálogo de DTOs](../references/api/dtos.md) apresenta tipos e validadores declarados em `*.dto.ts`. As referências são extraídas estaticamente e podem ser geradas sem banco ou servidor. Não são uma especificação OpenAPI completa nem um teste de autorização.

## Contrato verificável do Dicionário

O [OpenAPI do Dicionário](../references/api/data-dictionary.openapi.json) cobre as 14 operações do domínio, com parâmetros, DTOs de entrada, respostas e erros. É gerado pelo Swagger Nest sem iniciar AppModule ou serviços de negócio. Os testes usam controllers, serviços, JWT, guards e Prisma reais e validam as respostas contra os schemas exportados. Os POSTs mantêm o status 201 existente.

## Contrato verificável da administração Mobile

O [guia de administração de dispositivos](mobile-device-administration.md) liga as sete operações existentes ao [OpenAPI gerado](../references/api/mobile-device-admin.openapi.json), às permissões por loja, revisões, efeitos de credenciais e auditoria. Testes HTTP reais verificam os schemas, rollback, repetição e sanitização sem mudar os serviços de negócio. Os POSTs desse domínio preservam status 200.

## Contrato verificável de credenciais Mobile

O [guia de registro e credenciais](mobile-device-credentials.md) liga as cinco operações do controller ao [OpenAPI gerado](../references/api/mobile-device-credential.openapi.json). Os testes cobrem o escopo de provisionamento, registro público, reemissão, rotação, reuso e metadados do próprio dispositivo. Os POSTs desse controller retornam `201`.

## Contrato verificável do dispositivo Display

O OpenAPI parcial cobre oito operações do dispositivo. Os testes usam cliente, serviços e PostgreSQL reais e conferem permissões, concorrência, revogação e ativação do cache. A consulta de clima cobre localização da TV, contingência e tradução de falhas do provedor. [OpenAPI](../references/api/display-device.openapi.json) · [Pareamento](display-pairing.md) · [Configuração](display-configuration.md) · [Conteúdo](display-content.md) · [Clima](display-weather.md)

## Contrato verificável da administração do Display

As oito operações cobrem listagem, diagnóstico, cadastro, configuração, pareamento e exclusão. Os testes verificam permissões de operador, concorrência, projeção da telemetria e rollback de exclusão. [Contrato](display-admin.md) · [OpenAPI](../references/api/display-admin.openapi.json)

## Contrato verificável das playlists associadas ao Display

Seis operações cobrem consulta, associação, agenda, atividade, ordem e desvinculação. A prova verifica autorização, posições, revisões e rollback com Prisma e PostgreSQL reais. [Contrato](display-playlists.md) · [OpenAPI](../references/api/display-playlist.openapi.json)

## Contrato verificável do catálogo de mídias do Display

Doze operações cobrem uploads, consulta, prévia binária, metadados de playlists e ordem dos itens. O ensaio verifica permissões, deduplicação, recuperação de arquivo ausente e atualizações das revisões de conteúdo. [Contrato](display-media.md) · [OpenAPI](../references/api/display-media.openapi.json)

## Contrato verificável das listas de produtos vinculadas ao Display

Seis operações cobrem consulta, disponibilidade, vínculo, ordem, atividade e desvinculação. O ensaio verifica concessões combinadas, lojas, rollback e a revisão independente do snapshot de produtos. [Contrato](display-product-listing-assignments.md) · [OpenAPI](../references/api/display-product-listing-assignment.openapi.json)

## Contrato verificável do cadastro de listas de produtos do Display

Doze operações cobrem cadastro, busca, hierarquia mercadológica, seleção, prévia e destaque. Os testes verificam a leitura do VRMaster separada da persistência PDT e a confirmação e o rollback na troca de loja. [Contrato](display-product-listing-catalog.md) · [OpenAPI](../references/api/display-product-listing-catalog.openapi.json)

## Contrato verificável do cadastro de centros de custo

O OpenAPI reúne as 13 operações do controller. Os ensaios cobrem cadastro local, manutenção de rateio e importações VRMaster/Sankhya, incluindo acesso, integridade referencial e efeitos parciais. [OpenAPI](../references/api/cost-centers.openapi.json) · [Cadastro](cost-centers.md) · [Tipos de rateio](cost-center-types.md) · [Importações ERP](cost-center-imports.md)

## Contrato verificável do cadastro do Resultado Diário

Seis operações cobrem configuração, desativação, leitura de DREs e contas do VRMaster e restauração transacional. A prova executa o módulo de seed de inicialização e confirma a preservação das configurações. [Contrato](daily-result-config.md) · [OpenAPI](../references/api/daily-result-config.openapi.json)

## Contrato verificável da consolidação do Resultado Diário

Quatro operações cobrem simulação, confirmação, situação e estorno por loja e mês. O ensaio usa SQL fiscal e contábil real em ERP sintético, verifica rollback e aplica novos parâmetros após o estorno. [Contrato](daily-result-consolidation.md) · [OpenAPI](../references/api/daily-result-consolidation.openapi.json)

## Contrato verificável dos ajustes manuais do Resultado Diário

Duas operações cobrem a matriz de valores por centro de custo e a gravação com auditoria. O ensaio prova rollback, repetição e o efeito de uma linha criada na situação mensal inferida. [Contrato](daily-result-edit-values.md) · [OpenAPI](../references/api/daily-result-edit-values.openapi.json)

## Contrato verificável do detalhamento do Resultado Diário

Duas rotas cobrem a consulta por linha e a rota fixa de receita bruta. O ensaio verifica a seleção da fonte por loja e competência, os filtros e o rateio em um ERP de leitura. [Contrato](result-line-details.md) · [OpenAPI](../references/api/result-line-details.openapi.json)

## Contrato verificável da apuração do Resultado Diário

Três consultas agregadas cobrem a apuração operacional, os valores gravados e a combinação por loja e competência. O ensaio usa o SQL do VRMaster com dados sintéticos e confere as estimativas e a distribuição por centro de custo. [Contrato](dre-results.md) · [OpenAPI](../references/api/dre-results.openapi.json)

## Contrato verificável de releases do PDT Display

As nove operações de upload, publicação, exclusão, download e consulta pela TV têm schemas gerados e testes de permissões, persistência, bytes e cache. Os testes usam banco, pasta e APKs sintéticos e o cliente HTTP real da TV. [Contrato](display-releases.md) · [OpenAPI](../references/api/display-release.openapi.json)

## Contrato verificável de releases do PDT Mobile

Seis operações cobrem envio, manutenção, seleção da release publicada e downloads. O ensaio verifica permissões, prioridade de destaque, rollback, bytes e consumo de metadados pelo cliente Mobile. [Contrato](mobile-releases.md) · [OpenAPI](../references/api/mobile-release.openapi.json)

## Contrato verificável do Fluxo de Caixa Real

A consulta reúne saldo por conta, pagamentos, adiantamentos e recebimentos por baixa. O ensaio HTTP verifica escopo por loja e apuração em dois bancos descartáveis. [Contrato e conferência](fluxo-real.md) · [OpenAPI](../references/api/fluxo-real.openapi.json)

## Contrato verificável do comparativo de vendas

A consulta da Gestão a Vista tem OpenAPI próprio e teste HTTP com SQL real. O ensaio verifica filtros, acesso, agrupamento, períodos, percentuais e calendário em PostgreSQL descartável. [Contrato](cost-center-comparative.md) · [OpenAPI](../references/api/cost-center-comparative.openapi.json)

## Contrato verificável do executor SQL Sankhya

O contrato descreve o POST existente, as sessões da integração e a resposta dinâmica. Os testes usam parâmetros persistidos na fixture e um servidor Sankhya sintético em loopback. A revisão de acesso acompanha a H-07. [Guia](sankhya-query.md) · [OpenAPI](../references/api/snk-api.openapi.json)

## Contrato verificável de departamentos

As seis operações cobrem o cadastro no PDT e a importação da hierarquia VRMaster. O ensaio verifica JWT, integridade, gravações parciais, repetição e colisão de IDs automáticos com IDs importados. [Guia](departments.md) · [OpenAPI](../references/api/departments.openapi.json)

## Contrato verificável de lojas

As sete operações cobrem cadastro, opções por permissão e importação VRMaster. O ensaio verifica JWT, concessões, valores nulos, efeitos das FKs e falhas parciais. O guia também descreve os seletores Web que consomem as opções. [Guia](stores.md) · [OpenAPI](../references/api/stores.openapi.json)

## Contrato verificável de despesas e pré-despesas

As dez operações declaradas têm testes de acesso, roteamento, consulta/edição/exclusão de registros persistidos e integridade. O contrato explicita as falhas existentes de criação com rateios e da listagem de pré-despesas, sem tratar os status de sucesso declarados como prova de funcionamento. [Guia](expenses.md) · [OpenAPI](../references/api/expenses.openapi.json)

## Contrato verificável de permissões de usuário

As três operações cobrem catálogo ativo, leitura própria e administrativa e atualização das concessões globais ou por loja. O ensaio verifica guards, formato agrupado, intenção explícita, concorrência com exclusão do usuário, vínculos históricos e rollback por lote. [Guia](permissions.md) · [OpenAPI](../references/api/permissions.openapi.json)

## Contrato verificável de parâmetros da aplicação

As três operações cobrem listagem, valor efetivo e edição global ou por loja. Os testes verificam seleção de loja, tipos, fallback, [proteção de credenciais](parameters.md#segredos-e-falhas) e recuperação de falhas parciais. O [guia](parameters.md) explica como revisar vínculos históricos, conferir a [precisão numérica](parameters.md#precisão-numérica), identificar [JSON inválido](parameters.md#json-inválido) e [corrigir o valor pela Web](parameters.md#edição-e-recuperação-na-web). [OpenAPI](../references/api/parameters.openapi.json)

## Contrato verificável das seções compartilhadas de menu

Quatro operações cobrem consulta global, manutenção por qualquer uma das permissões de relatórios/dashboards, hierarquia e exclusão com vínculos. O ensaio verifica também nulls do PATCH, dados legados e lançadores desabilitados. [Guia](launcher-menu.md) · [OpenAPI](../references/api/launcher-menu.openapi.json)

## Contrato verificável da própria conta

Duas operações cobrem perfil da identidade autenticada e troca de senha. O ensaio verifica exclusão do hash na serialização, validação, escopo, versão da credencial, continuidade do JWT comum e recuperação de falha SQL. [Guia](account.md) · [OpenAPI](../references/api/account.openapi.json)

## Contrato verificável de notificações

Seis operações cobrem criação, caixa paginada, leitura, exclusão de vínculo e stream SSE. O ensaio verifica isolamento por identidade, rollback de criação aninhada, JSON livre, eventos reais e limites de reconexão/revalidação. E-mail fica desativado na fixture. [Guia](notifications.md) · [OpenAPI](../references/api/notifications.openapi.json)

Use `pnpm test:contracts` para os contratos parciais e as sondas de saúde. `pnpm test:journey:dictionary` testa os componentes Web do Dicionário ligados à API real. Ambos usam fixtures descartáveis. [Isolamento e limites da evidência](../testing.md)

## Confiabilidade da transmissão Mobile

A [transmissão Mobile](../applications/mobile/background-transmission.md#recibos-e-efeitos-na-api) possui provas de serviço/SQL para recibos, concorrência e rollback, executadas por `pnpm test:mobile-sync:postgres`. O reenvio de Balanço também atravessa o HTTP real. Esses endpoints de sincronização seguem fora das exportações OpenAPI parciais.

## Evoluir um contrato

- Preserve rotas, payloads, códigos de erro e compatibilidade com Web e versões instaladas dos dois clientes Android. Consulte a feature proprietária antes de mudar tipos ou obrigatoriedade de campos.
- Coloque validação de entrada nos DTOs e autorização nos guards/serviços existentes, incluindo escopo de loja e identidade do dispositivo. O bootstrap usa `ValidationPipe` com `whitelist` e `transform`; tipos TypeScript isolados não validam JSON em runtime.
- Use `ApiOperation`, `ApiResponse` e metadados dos DTOs para explicar o contrato quando disponíveis. Documente regras específicas no guia funcional e mantenha os testes HTTP/do serviço que as comprovam.
- Não importe `AppModule` ou inicialize a aplicação para gerar documentação: hooks de bootstrap sincronizam metadados, registram jobs e acessam integrações. A geração atual lê arquivos e não executa providers.
- Atualize as referências com `pnpm docs:generate` e valide com `pnpm docs:check`, `pnpm run build:api` e os testes da área. O inventário informa a cobertura de resumos Swagger para tornar a dívida visível.

| Contrato | Guia canônico |
| --- | --- |
| Identidade e integrações internas | [Identidade](../integrations/identity.md) |
| Perfil e troca de senha da própria identidade | [Conta do usuário](account.md) |
| Caixa de notificações, leitura, exclusão e eventos por usuário | [Notificações e SSE](notifications.md) |
| Login offline, dispositivo e sync Mobile | [Autenticação](../applications/mobile/device-authentication.md), [transmissão](../applications/mobile/background-transmission.md), [arquitetura Mobile](../applications/mobile/architecture.md) |
| Administração de dispositivos Mobile pela Web | [Contrato, escopo, revisão e auditoria](mobile-device-administration.md) |
| Registro, provisionamento e rotação Mobile | [Credenciais de dispositivo](mobile-device-credentials.md) |
| Relatórios e dashboards | [Report Builder](../features/report-builder.md), [Dashboard Builder](../features/dashboard-builder.md) |
| Seções compartilhadas e destinos de menu | [Seções de menu](launcher-menu.md) |
| Metadados e introspecção | [Dicionário de Dados](../database/data-dictionary.md) |
| Armazenamento, backup e arquivos | [Armazenamento](../operations/storage.md), [backup/restauração](../operations/backup-restore.md) |
| Sondas HTTP de saúde | [Contrato e diagnóstico](../operations/api-health.md) |
| Centros de custo, tipos de rateio e importações ERP | [Cadastro](cost-centers.md), [tipos de rateio](cost-center-types.md), [importações ERP](cost-center-imports.md) |
| Financeiro, saldos e movimentos realizados por loja | [Fluxo de Caixa Real](fluxo-real.md) |
| Gestão a Vista e comparação de vendas por centro de custo | [Comparativo de vendas](cost-center-comparative.md) |
| Sessão de integração e execução SQL Sankhya | [Executor SQL](sankhya-query.md) |
| Cadastro de departamentos e hierarquia mercadológica VRMaster | [Departamentos](departments.md) |
| Cadastro, opções por permissão, seletores Web e importação de lojas | [Lojas](stores.md) |
| Despesas e pré-despesas: acesso, roteamento, persistência e rateios | [Despesas](expenses.md) |
| Catálogo e concessões de usuários: leitura própria, global e lojas | [Permissões](permissions.md) |
| Parâmetros: tipos efetivos, fallback, escopo e segredos reconhecidos | [Parâmetros](parameters.md) |
| Credencial, vínculo e revogação da TV | [Pareamento do Display](display-pairing.md) |
| Configuração e revisões da tela enviadas à TV | [Configuração do Display](display-configuration.md) |
| Cadastro, vínculo, exclusão e diagnóstico do Display | [Administração do Display](display-admin.md) |
| Manifesto, mídia e imagens de produtos da TV | [Entrega de conteúdo](display-content.md) |
| Localização, observação e contingência do clima da TV | [Clima no PDT Display](display-weather.md) |
| Publicação e atualização da TV | [Contrato HTTP](display-releases.md), [operação de releases](../operations/display-releases.md) |
