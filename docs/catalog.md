# Guias do PDT Connect

Use este índice para encontrar a orientação da área. O [índice de engenharia](README.md) reúne arquitetura, desenvolvimento e decisões. Os guias foram consolidados neste diretório; as referências de dados, UI e API são mantidas por geração.

Consulte também [documentação viva](living-documentation.md), [referência dos bancos](references/database/README.md), [componentes](components/README.md) e [contratos da API](api/README.md).

Para composição Web, o [guia de diálogos](components/dialogs.md) diferencia confirmações, detalhes e áreas de trabalho; a Web mantém seus contratos e exemplos verificáveis.

## Dados e integrações

| Assunto | Área responsável | Referência |
| --- | --- | --- |
| Metadados, introspecção e sincronização Prisma | API e Web de Dados | [Dicionário de Dados](database/data-dictionary.md) |
| Migrations e verificação de upgrade do banco principal | API e Operação | [Evolução do PostgreSQL](database/README.md#evolução-do-postgresql-da-api) |
| Fontes, desenho, execução e publicação de relatórios | API e Web de Relatórios | [Report Builder](features/report-builder.md) |
| Design e publicação de dashboards | API e Web de Dashboards | [Dashboard Builder](features/dashboard-builder.md) |
| Seções compartilhadas e destinos de menu de relatórios/dashboards | API e Web de Relatórios e Dashboards | [Acesso, hierarquia e exclusão](api/launcher-menu.md) |
| Configuração de vendas por centro de custo | API e Web de Dashboards | [Vendas detalhadas](features/sales-dashboard.md) |
| Cadastro de centros de custo no PostgreSQL próprio | API Administrativa | [Contrato do CRUD](api/cost-centers.md) |
| Cadastro e importação de departamentos | API Administrativa / Web da Curva ABC | [Hierarquia, acesso e integridade](api/departments.md) |
| Cadastro, opções e seletores de lojas | API de Configuração / Web de Lojas | [Permissões, integridade e importação](api/stores.md) |
| Catálogo e concessões globais/por loja de usuários | API de Configuração / Web de Permissões / Mobile | [Acesso, projeção e lote transacional](api/permissions.md) |
| Perfil e troca de senha da própria conta | API de Identidade / Web de Conta | [Identidade, serialização e efeitos na credencial](api/account.md) |
| Caixa de notificações, vínculos de leitura e eventos SSE | API e Web de Notificações | [Contrato HTTP, entrega e limites](api/notifications.md) |
| Parâmetros globais e por loja da aplicação | API de Configuração / Web de Parâmetros | [Tipos, fallback, persistência e mascaramento](api/parameters.md) |
| Despesas e pré-despesas | API Administrativa / Financeiro | [Acesso, roteamento e limites dos rateios](api/expenses.md) |
| Tipos de rateio | API Administrativa / Web Financeiro | [Contrato, efeitos e recuperação](api/cost-center-types.md) |
| Importações de centros e tipos de rateio do VRMaster e do Sankhya | API Administrativa / Web Financeiro | [Acesso, ordem das gravações e falhas](api/cost-center-imports.md) |
| Fluxo de Caixa Real | API e Web Financeiro | [Abertura, movimentos, conferência e acesso](api/fluxo-real.md) |
| Comparativo de vendas da Gestão a Vista | API Administrativa / Web de Gestão a Vista | [Períodos, agrupamento, indicadores e acesso](api/cost-center-comparative.md) |
| Sessões e execução SQL pela integração Sankhya | API de Integrações | [Entrada, conversões, erros e acesso](api/sankhya-query.md) |
| Exceções de contas, configuração e restauração das linhas do Resultado Diário | API e Web de Resultado Diário | [Uso e apuração](features/daily-result.md) · [Contrato do cadastro](api/daily-result-config.md) |
| Situação mensal, checagem fiscal, consolidação e estorno | API e Web de Resultado Diário | [Contrato de consolidação](api/daily-result-consolidation.md) |
| Matriz de edição e auditoria de valores mensais | API e Web de Resultado Diário | [Ajustes manuais](api/daily-result-edit-values.md) |
| Detalhe de linhas, filtros de centros e fontes por competência | API e Web de Resultado Diário | [Detalhamento](api/result-line-details.md) |
| Apuração operacional, valores gravados e consulta por competência | API de Resultado Diário | [Apuração](api/dre-results.md) |
| Identidade e autorização de integrações internas, incluindo IA-MNS | API de Identidade e Integrações | [Identidade PDT Connect](integrations/identity.md) |

## Componentes e clientes

| Assunto | Área responsável | Referência |
| --- | --- | --- |
| Componentes de CRUD baseados em GridForm | Web | [GridForm](components/grid-form.md) |
| Seleção local/remota, lotes, páginas e teclado | Web | [MultiSelect](components/multi-select.md) |
| Identidade das tabelas | Web | [Padrão de tabelas](components/tables.md) |
| Identidade visual do Mobile e paridade com a Web | PDT Mobile e Web | [Identidade Visual Mobile](components/mobile-visual-identity.md) |
| Arquitetura offline, outbox e operação | PDT Mobile e API de sincronização | [Arquitetura Mobile](applications/mobile/architecture.md) |
| Credenciais, autorização offline e execução em segundo plano | PDT Mobile e API de sincronização | [Autenticação do dispositivo](applications/mobile/device-authentication.md), [Transmissão persistente](applications/mobile/background-transmission.md) |
| Administração de dispositivos, revisão de autorização e auditoria | API de Dispositivos e Web de Configurações | [Contrato e fluxo administrativo](api/mobile-device-administration.md) |
| Registro, provisionamento e rotação de credenciais Mobile | API de Dispositivos e PDT Mobile | [Contrato de credenciais](api/mobile-device-credentials.md) |
| Execução local e arquitetura da TV | PDT Display | [README do Display](../apps/pdt-display/README.md) |
| Pareamento, credencial e revogação da TV | API de Display e PDT Display | [Contrato e homologação do pareamento](api/display-pairing.md) |
| Configuração, revisões e leitura autenticada da tela | API de Display, Web de Configurações e PDT Display | [Configuração enviada à TV](api/display-configuration.md) |
| Cadastro, vínculo, exclusão e diagnóstico do Display | API de Display e Web de Configurações | [Administração do Display](api/display-admin.md) |
| Vínculos, agendamento e ordem de playlists | API de Display e Web de Configurações | [Playlists associadas](api/display-playlists.md) |
| Upload, prévia, catálogo de mídia e itens de playlists | API de Display e Web de Configurações | [Catálogo de mídias e playlists](api/display-media.md) |
| Disponibilidade, atividade e ordem das listas de produtos por tela | API de Display e Web de Configurações | [Listas de produtos vinculadas](api/display-product-listing-assignments.md) |
| Cadastro de listas, filtros de produtos no ERP, seleção e destaque | API de Display e Web de Configurações | [Cadastro de listas de produtos](api/display-product-listing-catalog.md) |
| Manifesto, downloads e autorização do conteúdo da TV | API de Display e PDT Display | [Entrega de conteúdo](api/display-content.md) |
| Localização, provedor e caches de clima da TV | API de Display e PDT Display | [Clima no PDT Display](api/display-weather.md) |
| Programação offline, cache de produtos e recuperação de downloads | PDT Display | [Continuidade de conteúdo](applications/display/content-continuity.md) |

## Operação e releases

| Assunto | Área responsável | Referência |
| --- | --- | --- |
| Raiz de arquivos, migração e gerenciador | API de Armazenamento e Operação | [Armazenamento de arquivos](operations/storage.md) |
| Conferência de APKs após interrupção ou restauração | API de Releases e Operação | [Recuperação de publicações Android](operations/storage.md#recuperação-de-publicações-android) |
| Backup criptografado, Google Drive e recuperação | API de Backup e Operação | [Backup e restauração](operations/backup-restore.md) |
| Saúde do processo da API e acesso ao PostgreSQL principal | API e Operação | [Saúde da API](operations/api-health.md) |
| Versão do monorepo e contadores de build | Mantenedor e responsáveis pelas releases | [Versionamento](operations/versioning.md) |
| Build, assinatura, atualização e publicação do Mobile | PDT Mobile, API de Releases e Operação | [Build Android local](applications/mobile/android-build.md), [contrato HTTP](api/mobile-releases.md) |
| Build, assinatura, atualização e publicação do Display | PDT Display, API de Releases e Operação | [Guia operacional](operations/display-releases.md), [contrato HTTP](api/display-releases.md) |

## Auditorias, diagnósticos e planos anteriores

Use estes registros como evidência e contexto da revisão indicada. Confirme o estado vigente no código e nos guias da área antes de reutilizar comandos ou conclusões.

| Área responsável | Registros |
| --- | --- |
| API e Web de Dashboards | [Auditoria do Dashboard Builder](history/dashboard-builder-audit.md) |
| API e Web de Relatórios | [Plano de integração](history/report-builder-integration-plan.md), [auditoria de paridade](history/report-builder-poc-parity-audit.md), [auditoria de segurança e performance](history/report-builder-security-audit.md) |
| PDT Mobile, Web e API de sincronização | [Auditoria de transmissão](history/mobile-data-transmission-audit.md), [análise de administração de dispositivos](history/mobile-device-web-administration-analysis.md), [diagnóstico de lock do Balanço](history/mobile-sync-balanco-orphan-lock-investigation.md), [proposta de Quebra](history/pdt-mobile-lancamento-quebra-plano.md) |
| PDT Display, Web e API de Display | [Diagnóstico de playlists](history/display-playlists-diagnostico.md) |
| API e Web de Compras | [Registro de integração do OKR de Compras](history/okr-integration.md) |
