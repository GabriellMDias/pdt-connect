# Guias do PDT Connect

Use este índice para encontrar a orientação da área. O [índice de engenharia](../docs/README.md) reúne arquitetura, desenvolvimento e decisões. Os caminhos existentes dos guias são preservados.

## Dados e integrações

| Assunto | Área responsável | Referência |
| --- | --- | --- |
| Metadados, introspecção e sincronização Prisma | API e Web de Dados | [Dicionário de Dados](data-dictionary.md) |
| Fontes, desenho, execução e publicação de relatórios | API e Web de Relatórios | [Report Builder](report-builder.md) |
| Design e publicação de dashboards | API e Web de Dashboards | [Dashboard Builder](dashboard-builder.md) |
| Configuração de vendas por centro de custo | API e Web de Dashboards | [Vendas detalhadas](dashboard-vendas-detalhadas.md) |
| Exceções de contas na DRE do VRMaster | API e Web de Resultado Diário | [Resultado Diário](resultado-diario.md) |
| Identidade e autorização de integrações internas, incluindo IA-MNS | API de Identidade e Integrações | [Identidade PDT Connect](integration-identity.md) |

## Componentes e clientes

| Assunto | Área responsável | Referência |
| --- | --- | --- |
| Componentes de CRUD baseados em GridForm | Web | [GridForm](GridForm-Guide.md) |
| Identidade das tabelas | Web | [Padrão de tabelas](tabelas-pdt-connect.md) |
| Identidade visual do Mobile e paridade com a Web | PDT Mobile e Web | [Identidade Visual Mobile](Identidade-Visual-Mobile.md) |
| Arquitetura offline, outbox e operação | PDT Mobile e API de sincronização | [Arquitetura Mobile](Mobile-Arquitetura-e-Operacao.md) |
| Credenciais, autorização offline e execução em segundo plano | PDT Mobile e API de sincronização | [Autenticação do dispositivo](../apps/mobile/docs/device-authentication.md), [Transmissão persistente](../apps/mobile/docs/background-transmission.md) |
| Execução local e arquitetura da TV | PDT Display | [README do Display](../apps/pdt-display/README.md) |

## Operação e releases

| Assunto | Área responsável | Referência |
| --- | --- | --- |
| Raiz de arquivos, migração e gerenciador | API de Armazenamento e Operação | [Armazenamento de arquivos](armazenamento-de-arquivos.md) |
| Backup criptografado, Google Drive e recuperação | API de Backup e Operação | [Backup e restauração](backup-e-restauracao.md) |
| Versão do monorepo e contadores de build | Mantenedor e responsáveis pelas releases | [Versionamento](versionamento.md) |
| Build, assinatura, atualização e publicação do Mobile | PDT Mobile e Operação | [Build Android local](mobile-local-android-build.md) |
| Build, assinatura, atualização e publicação do Display | PDT Display e Operação | [Releases do PDT Display](pdt-display-releases.md) |

## Auditorias, diagnósticos e planos anteriores

Use estes registros como evidência e contexto da revisão indicada. Confirme o estado vigente no código e nos guias da área antes de reutilizar comandos ou conclusões.

| Área responsável | Registros |
| --- | --- |
| API e Web de Dashboards | [Auditoria do Dashboard Builder](dashboard-builder-audit.md) |
| API e Web de Relatórios | [Plano de integração](report-builder-integration-plan.md), [auditoria de paridade](report-builder-poc-parity-audit.md), [auditoria de segurança e performance](report-builder-security-audit.md) |
| PDT Mobile, Web e API de sincronização | [Auditoria de transmissão](mobile-data-transmission-audit.md), [análise de administração de dispositivos](mobile-device-web-administration-analysis.md), [diagnóstico de lock do Balanço](mobile-sync-balanco-orphan-lock-investigation.md), [proposta de Quebra](pdt-mobile-lancamento-quebra-plano.md) |
| PDT Display, Web e API de Display | [Diagnóstico de playlists](display-playlists-diagnostico.md) |
| API e Web de Compras | [Registro de integração do OKR de Compras](okr-integration.md) |
