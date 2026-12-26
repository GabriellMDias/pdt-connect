# Rotas e contratos declarados da API

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

Inventário estático: **64 controllers**, **366 rotas declaradas**, **211 classes DTO** em arquivos `*.dto.ts`. **227 rotas** têm resumo `ApiOperation`. O prefixo `/api` vem do bootstrap. Guards/decorators são declarações do código, não prova de autorização efetiva de uma requisição.

O inventário lê AST TypeScript. A geração ocorre sem importar AppModule, executar providers de negócio, abrir portas ou conectar a serviços. O Swagger em `/api-docs` continua a referência interativa da aplicação executada. Esta lista não é uma especificação OpenAPI completa: retornos inferidos, tipos importados, interceptors, guards globais e validações de serviço precisam ser conferidos na fonte e nos testes HTTP.

[Contrato OpenAPI do Dicionário de Dados](data-dictionary.openapi.json) — as 14 operações deste domínio possuem entradas, respostas e erros declarados. Exportado pelo Swagger Nest em contexto isolado, sem hooks ou serviços reais; respostas reais são verificadas nos testes HTTP.

[Contrato OpenAPI da administração de dispositivos Mobile](mobile-device-admin.openapi.json) — sete operações com escopo de lojas, revisão de autorização, revogação e auditoria sanitizada. Respostas verificadas em HTTP e PostgreSQL descartável.

[Contrato OpenAPI das credenciais de dispositivo Mobile](mobile-device-credential.openapi.json) — cinco operações de provisionamento, registro, rotação e metadados, verificadas em HTTP e PostgreSQL descartável.

[Contrato OpenAPI do dispositivo Display](display-device.openapi.json) — oito operações de pareamento, heartbeat, configuração, conteúdo e clima. Respostas JSON, arquivos e autorização verificados com clientes reais e infraestrutura descartável.

[Contrato OpenAPI da administração do Display](display-admin.openapi.json) — cadastro, configuração, pareamento, exclusão e diagnóstico com permissões de operador.

[Contrato OpenAPI das playlists associadas ao Display](display-playlist.openapi.json) — seis operações de agendamento, ordem e vínculo verificadas com PostgreSQL descartável.

[Contrato OpenAPI do catálogo de mídias e playlists do Display](display-media.openapi.json) — doze operações de upload, prévia, catálogo e ordem de itens verificadas com PostgreSQL e arquivos descartáveis.

[Contrato OpenAPI das listas de produtos vinculadas ao Display](display-product-listing-assignment.openapi.json) — seis operações de consulta, disponibilidade, ordem e vínculo verificadas com PostgreSQL descartável.

[Contrato OpenAPI do cadastro de listas de produtos do Display](display-product-listing-catalog.openapi.json) — doze operações de cadastro, consulta ao ERP, seleção, prévia e destaque verificadas com PostgreSQL descartável.

[Contrato OpenAPI do cadastro do Resultado Diário](daily-result-config.openapi.json) — seis operações de configuração, consulta contábil ao ERP e restauração verificadas com PostgreSQL descartável.

[Contrato OpenAPI da consolidação do Resultado Diário](daily-result-consolidation.openapi.json) — quatro operações de simulação, confirmação, situação e estorno verificadas com PostgreSQL descartável.

[Contrato OpenAPI dos ajustes manuais do Resultado Diário](daily-result-edit-values.openapi.json) — consulta da matriz, gravação e auditoria verificadas com PostgreSQL descartável.

[Contrato OpenAPI do detalhamento do Resultado Diário](result-line-details.openapi.json) — duas rotas com seleção da fonte por loja e mês verificadas com PostgreSQL descartável.

[Contrato OpenAPI da apuração do Resultado Diário](dre-results.openapi.json) — três consultas agregadas com valores gravados e SQL operacional verificados em PostgreSQL descartável.

[Contrato OpenAPI de releases do PDT Display](display-release.openapi.json) — nove operações de publicação, download e consulta autenticada pela TV, verificadas com PostgreSQL e arquivos descartáveis.

[Contrato OpenAPI de releases do PDT Mobile](mobile-release.openapi.json) — seis operações de publicação e download, verificadas com PostgreSQL, arquivos descartáveis e o cliente de metadados Mobile.

[Contrato OpenAPI de centros de custo, rateio e importações ERP](cost-centers.openapi.json) — 13 operações com regras de acesso e efeitos PDT/ERP verificados em bancos descartáveis.

[Contrato OpenAPI do comparativo de vendas por centro de custo](cost-center-comparative.openapi.json) — períodos, percentuais, agrupamento e acesso verificados com SQL real e ERP descartável.

[Contrato OpenAPI do Fluxo de Caixa Real](fluxo-real.openapi.json) — abertura, pagamentos, adiantamentos e baixas por loja em PostgreSQL descartável.

[Contrato OpenAPI do executor SQL Sankhya](snk-api.openapi.json) — validação, sessões e conversão dos resultados verificadas com parâmetros reais da fixture e provedor em loopback.

[Contrato OpenAPI de departamentos](departments.openapi.json) — seis operações de cadastro e importação da hierarquia VRMaster verificadas em PostgreSQL descartável.

[Contrato OpenAPI de lojas](stores.openapi.json) — sete operações de cadastro, opções por permissão e importação VRMaster verificadas em PostgreSQL descartável.

[Contrato OpenAPI de despesas e pré-despesas](expenses.openapi.json) — dez operações declaradas com acesso, roteamento, CRUD persistido e falhas de rateio verificados em PostgreSQL descartável.

[Contrato OpenAPI de permissões de usuário](permissions.openapi.json) — três operações com catálogo ativo, leitura própria/administrativa, concessões globais/por loja e rollback do lote verificados em PostgreSQL descartável.

[Contrato OpenAPI de parâmetros da aplicação](parameters.openapi.json) — três operações com tipos efetivos, fallback global/loja, escrita por escopo e mascaramento dos segredos reconhecidos verificados em PostgreSQL descartável.

[Contrato OpenAPI das seções compartilhadas de menu](launcher-menu.openapi.json) — quatro operações com acesso global, hierarquia e bloqueio de exclusão por filhos e lançadores verificados em PostgreSQL descartável.

[Contrato OpenAPI da própria conta](account.openapi.json) — duas operações com escopo da identidade, perfil sem hash e troca de senha com versão da credencial verificados em PostgreSQL descartável.

[Contrato OpenAPI de notificações e SSE](notifications.openapi.json) — seis operações com identidade, paginação, leitura/exclusão de vínculos, criação atômica e eventos SSE verificadas em infraestrutura descartável.

| Controller | Rotas |
| --- | ---: |
| [ConsumoController](ConsumoController.md) | 4 |
| [ControleQuebrasController](ControleQuebrasController.md) | 1 |
| [CostCenterComparativeController](CostCenterComparativeController.md) | 1 |
| [CostCentersController](CostCentersController.md) | 13 |
| [CurvaAbcController](CurvaAbcController.md) | 1 |
| [DepartmentsController](DepartmentsController.md) | 6 |
| [DailyResultConfigController](DailyResultConfigController.md) | 6 |
| [DailyResultConsolidationController](DailyResultConsolidationController.md) | 2 |
| [DailyResultEditValuesController](DailyResultEditValuesController.md) | 2 |
| [DreController](DreController.md) | 14 |
| [MonthlyResultConsolidationsController](MonthlyResultConsolidationsController.md) | 2 |
| [ResultLinesController](ResultLinesController.md) | 2 |
| [ExpensesController](ExpensesController.md) | 10 |
| [OkrCompradoresController](OkrCompradoresController.md) | 10 |
| [RupturaController](RupturaController.md) | 1 |
| [VendaDiaDController](VendaDiaDController.md) | 1 |
| [VendaDiariaCentroCustoController](VendaDiariaCentroCustoController.md) | 1 |
| [AnalysisController](AnalysisController.md) | 9 |
| [SpedAnalysisGroupsController](SpedAnalysisGroupsController.md) | 6 |
| [SpedRulesController](SpedRulesController.md) | 20 |
| [AppController](AppController.md) | 2 |
| [AuthController](AuthController.md) | 2 |
| [IntegrationController](IntegrationController.md) | 5 |
| [CodeJobsController](CodeJobsController.md) | 16 |
| [ReportEmailSchedulesController](ReportEmailSchedulesController.md) | 12 |
| [DbScriptsController](DbScriptsController.md) | 9 |
| [ParametersController](ParametersController.md) | 3 |
| [PermissionsController](PermissionsController.md) | 3 |
| [StoresController](StoresController.md) | 7 |
| [AccountController](AccountController.md) | 2 |
| [UsersController](UsersController.md) | 7 |
| [DashboardController](DashboardController.md) | 19 |
| [DashboardRuntimeController](DashboardRuntimeController.md) | 9 |
| [DataDictionaryController](DataDictionaryController.md) | 14 |
| [DisplayMediaController](DisplayMediaController.md) | 12 |
| [DisplayProductListingController](DisplayProductListingController.md) | 12 |
| [DisplayAdminController](DisplayAdminController.md) | 8 |
| [DisplayContentController](DisplayContentController.md) | 3 |
| [DisplayPlaylistController](DisplayPlaylistController.md) | 6 |
| [DisplayProductListingAssignmentController](DisplayProductListingAssignmentController.md) | 6 |
| [DisplayController](DisplayController.md) | 6 |
| [EmailTestController](EmailTestController.md) | 1 |
| [FinanceiroFluxoMensalController](FinanceiroFluxoMensalController.md) | 1 |
| [FluxoRealController](FluxoRealController.md) | 1 |
| [TopController](TopController.md) | 10 |
| [IaMnsController](IaMnsController.md) | 1 |
| [LauncherMenuController](LauncherMenuController.md) | 4 |
| [DeviceSyncController](DeviceSyncController.md) | 5 |
| [MobileDeviceAdminController](MobileDeviceAdminController.md) | 7 |
| [MobileDeviceController](MobileDeviceController.md) | 5 |
| [MobileSyncAdminController](MobileSyncAdminController.md) | 2 |
| [MobileSyncController](MobileSyncController.md) | 2 |
| [DisplayUpdatesAdminController](DisplayUpdatesAdminController.md) | 5 |
| [DisplayUpdatesPublicController](DisplayUpdatesPublicController.md) | 3 |
| [MobileUpdatesAdminController](MobileUpdatesAdminController.md) | 4 |
| [MobileUpdatesPublicController](MobileUpdatesPublicController.md) | 2 |
| [NotificationsController](NotificationsController.md) | 6 |
| [ReportBuilderController](ReportBuilderController.md) | 15 |
| [ReportLauncherAdminController](ReportLauncherAdminController.md) | 4 |
| [ReportLaunchersController](ReportLaunchersController.md) | 1 |
| [ReportRuntimeController](ReportRuntimeController.md) | 4 |
| [SnkApiController](SnkApiController.md) | 1 |
| [StorageFilesController](StorageFilesController.md) | 6 |
| [StorageController](StorageController.md) | 1 |

[DTOs e validações declaradas](dtos.md) · [Uso, segurança e manutenção dos contratos](../../api/README.md)
