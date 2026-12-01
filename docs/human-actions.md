# Ações humanas

Registre aqui decisões do mantenedor, configurações com acesso externo e validações que dependem de pessoas ou ambientes específicos. A fundação de engenharia pode seguir para revisão com as ações abaixo em aberto. Execute primeiro a preparação que estiver ao alcance da equipe.

A documentação viva pode ser gerada e validada localmente sem ação humana ou credenciais. As ações abaixo continuam condicionais às próximas fases; não bloqueiam a consolidação dos guias e dos catálogos. Não há pedido de acesso a produção nesta rodada.

Os contratos HTTP e a jornada do Dicionário também possuem fixtures próprias, sem acesso externo. H-03 continua aplicável à homologação com aparelhos e integrações representativas, não aos testes locais descartáveis.

## H-01

- [ ] **Política de checks no GitHub.** Em validação remota · administrador do repositório.
- Preparação em 2026-11-30. O repositório público tem revisão de dependências habilitada, alertas e PRs de segurança do Dependabot, varredura de segredos e proteção de push. A primeira execução do PR de adaptação confirmou os perfis no GitHub e identificou uma falha de lint na fixture Web. [PR de adaptação](https://github.com/GabriellMDias/pdt-connect/pull/11) · [Primeira execução](https://github.com/GabriellMDias/pdt-connect/actions/runs/46541126655)
- A segunda execução aprovou a Web e bloqueou o PR por avisos de dependências, esgotamento do heap do Jest da API e timeout no teste de navegador do Editor de Relatórios. Os pares de pacote e versão sinalizados com severidade alta ou crítica no lockfile pnpm também aparecem entre as entradas removidas dos lockfiles npm. A revisão segue ativa para orientar a correção. [Segunda execução](https://github.com/GabriellMDias/pdt-connect/actions/runs/46542701108)
- O perfil da API passou no GitHub com as 127 suítes Jest divididas em dois processos. O timeout recorrente no Editor de Relatórios levou à sincronização do teste com o timer do atalho de salvar antes de liberar a resposta sintética. [Execução com API aprovada](https://github.com/GabriellMDias/pdt-connect/actions/runs/46545395102)
- A ocorrência do GitGuardian no teste de upgrade do PostgreSQL foi verificada no commit de origem. O trecho insere dados sintéticos em banco descartável. O check passou após a classificação como falso positivo. Os avisos de `image-size` motivaram a atualização isolada do Metro para Mobile e Display. [Validação após a triagem](https://github.com/GabriellMDias/pdt-connect/actions/runs/46630769656) · [Revisão de dependências](ci.md#revisão-de-dependências-e-política-do-mantenedor)
- O gate apontou Zod 3 no Chromium BiDi do Puppeteer 24. A troca isolada para Zod 4 alterou o erro do parser BiDi. Os source maps dos bundles npm 157.0.8103-0, 158.0.8127-123 e 160.0.8195-0 ainda identificavam Zod 4.6.5 embutido. A correção remove a ponte BiDi que as aplicações não usam. [Revisão de dependências](ci.md#revisão-de-dependências-e-política-do-mantenedor)
- Após a correção do SheetJS da Web, a revisão do GitHub apontou `tmp` 0.2.5 no ExcelJS da API e um segundo aviso na 0.2.6. O lockfile fixa 0.2.7 e o workflow continua exigindo a revisão sem exceções de advisories. [Check de 0.2.5](https://github.com/GabriellMDias/pdt-connect/actions/runs/46691977240/job/142801558215) · [Check de 0.2.6](https://github.com/GabriellMDias/pdt-connect/actions/runs/46693025877/job/142805619363)
- Tornar `PDT required gate` obrigatório quando o check passar na CI e o workflow estiver disponível aos PRs baseados na `main`. A `main` atual ainda é a base dos chamados e antecede o workflow. Encerrar com a verificação das regras efetivas. [Escopo e política](ci.md#revisão-de-dependências-e-política-do-mantenedor)

- A [consolidação local de 2026-11-16](validation/2026-11-16-foundation-consolidation.md) aprovou os seis perfis, incluindo o portal e o isolamento do build de produto.

## H-02

- [ ] **Público e acesso do portal.** Pendente · mantenedor do PDT Connect.
- O piloto em loopback já permite avaliar os guias e contratos. Antes de ampliar o acesso, decidir o público, a hospedagem interna e se o escopo inclui chamadas à API. Encerrar com o escopo registrado e a verificação de acesso e isolamento do build. [Portal local](living-documentation.md#portal-local)

## H-03

- [ ] **Ambiente e aparelhos para homologação.** Condicional · mantenedor e operação.
- Quando um teste da [etapa 7](implementation-plan.md) exigir dependências representativas, indicar o ambiente isolado, os dados permitidos e a disponibilidade de coletor e Android TV. Encerrar com os cenários executados e suas evidências, incluindo recuperação ou upgrade quando aplicável.
- No coletor, usar o [roteiro de transmissão](applications/mobile/background-transmission.md#roteiro-de-aparelho-real) para conferir a retomada pelo worker nativo e a credencial do aparelho. O [ensaio local de Balanço](validation/2026-11-13-mobile-outbox-replay.md) já cobre o reenvio após a perda da resposta HTTP.
- O [ciclo de credenciais no servidor](validation/2026-11-13-mobile-device-credentials.md) tem prova HTTP local para registro, reemissão, rotação e reuso. O [roteiro de autenticação](applications/mobile/device-authentication.md#teste-em-aparelho-real) cobre seu uso pelo app e pelo SecureStore no coletor.
- O [pareamento Display](validation/2026-11-16-display-pairing.md) tem prova local com cliente HTTP da TV, vínculo concorrente e invalidação da credencial. O [roteiro em Android TV](api/display-pairing.md#validação-e-teste-em-android-tv) cobre persistência, reinício, rede, revogação e navegação por controle remoto no aparelho.
- A [configuração da TV](validation/2026-11-16-display-configuration.md) tem prova local de identidade, edição concorrente e leitura pelo cliente. O [roteiro de configuração](api/display-configuration.md#consumo-e-compatibilidade-da-tv) acrescenta atualização visual, reinício, falha de rede e renomeação da loja sem nova revisão da tela.
- A [entrega de conteúdo](validation/2026-11-16-display-content.md) tem prova local da API até arquivos/SQLite do Display, incluindo degradação do ERP. A [homologação de conteúdo](api/display-content.md#cache-da-tv-e-validação) ainda exige reprodução/decoder, ciclo de vida Android e provedor de imagem representativos.
- A prova de releases cobre publicação, download e validação dos metadados pelo cliente da TV. Em aparelho, instale uma APK oficial anterior e confirme detecção, download, permissão do instalador, atualização sobre a versão instalada e retorno à reprodução. [Evidência local](validation/2026-11-16-display-releases.md) · [Roteiro](operations/display-releases.md#7-validar-a-publicação)
- Para clima, confirme em TV o rótulo da cidade, a troca de localização, a retenção durante falha temporária e a ocultação de observação vencida. O teste local cobre o cliente e as falhas de transporte com provedor sintético. [Contrato e limites](api/display-weather.md#consumo-na-tv)
- Para homologar um upgrade, indicar o commit e o histórico de migrations do servidor de origem ou o `versionCode` e o commit do APK distribuído. A [prova local da API](validation/2026-11-13-database-upgrade.md) parte da release GitHub `v1.1.2` com dados sintéticos.
- Para o ensaio operacional de recuperação, indicar um destino isolado e um pacote autorizado. A [prova sintética](validation/2026-11-13-backup-recovery.md) já cobre o CLI e o layout recuperado. Use o [procedimento de troca de servidor](operations/backup-restore.md#recuperação-em-outro-servidor) para definir as verificações de configuração, permissões e funcionamento da aplicação.

## H-04

- [ ] **Destino e retenção de diagnósticos.** Condicional · mantenedor e operação.
- Se a [etapa 7](implementation-plan.md) propuser enviar telemetria a outro sistema, decidir destino, responsáveis, permissões de acesso e retenção. Encerrar com a decisão e evidência de que o sinal recebido exclui segredos e dados pessoais desnecessários.
- Ao configurar um consumidor para as [sondas HTTP da API](operations/api-health.md), definir frequência e reação no ambiente alvo. Considere a conectividade que `ready` mede e a recusa de rotas de produto durante a manutenção do backup.

## H-05

- [ ] **Política de acesso das importações legadas VRMaster.** Pendente · mantenedor e operação.
- `POST /api/cost-centers/get-cost-center-vr` e `POST /api/departments/get-departments-vr` gravam no PDT sem exigir JWT na API. Identificar os consumidores e os controles de acesso do ambiente, decidir a autenticação exigida e coordenar a transição dos clientes existentes. Encerrar com a decisão e a verificação de acesso pelos consumidores autorizados. [Centros de custo](api/cost-center-imports.md) · [Departamentos](api/departments.md)

## H-06

- [ ] **Alcance da permissão do comparativo por loja.** Pendente · mantenedor e responsável pela Gestão a Vista.
- A consulta `GET /api/cost-center-comparative` verifica a permissão de consulta e usa as lojas informadas na query, inclusive quando a concessão do operador está associada a outra loja. Definir o alcance esperado, identificar consumidores e coordenar a eventual transição com o seletor Web. Encerrar com a decisão e testes de acesso entre lojas. [Contrato observado](api/cost-center-comparative.md)

## H-07

- [ ] **Acesso e alcance do executor SQL Sankhya.** Pendente · mantenedor e responsável pela integração.
- `POST /api/snk-api/execute-query` aceita SQL sem JWT e o encaminha com o usuário global da integração. Identificar os consumidores e o acesso pela infraestrutura, definir a autorização e o alcance dos comandos e coordenar a transição. Encerrar com a decisão e testes dos consumidores autorizados. [Contrato observado](api/sankhya-query.md)

## H-08

- [ ] **Consumidores e acesso de despesas e pré-despesas.** Pendente · mantenedor e responsável pelo Financeiro.
- As rotas exigem JWT de usuário ativo e permitem leitura e escrita globais sem concessões nomeadas. Identificar clientes externos/anteriores e definir permissões e escopo de loja antes de alterar o acesso. A busca no monorepo não encontrou consumo direto nos três clientes. Encerrar com a decisão e testes de acesso entre lojas; as falhas técnicas de criação/rateio e roteamento ficam no plano de implementação. [Contrato observado](api/expenses.md)

## H-09

- [ ] **Alcance administrativo das permissões por loja.** Pendente · mantenedor e responsável pela administração de usuários.
- Os guards de `GET /api/permissions` e `PATCH /api/permissions/:userId`, e a leitura administrativa de outro usuário, aceitam uma concessão ativa de consulta/edição associada a qualquer loja. Definir se essa administração deve continuar global ou ter alcance por loja, considerando os operadores existentes e a Web. Preservar a leitura das próprias concessões usada pela Web e pelo Mobile. Encerrar com a decisão e testes da política escolhida; validação do DTO e recuperação dos lotes ficam no plano técnico. [Contrato observado](api/permissions.md)
- A prova de 2026-11-18 verificou o mesmo limite no cadastro de parâmetros: `parameters:consultar` e `parameters:editar` não restringem a loja consultada ou alterada. Incluir esse domínio na decisão de alcance administrativo, preservando os consumidores internos e a edição global autorizada. [Contrato de parâmetros](api/parameters.md)

## H-10

- [ ] **Criação de notificações e duração da autorização SSE.** Pendente · mantenedor e responsável pela identidade.
- O POST atual aceita qualquer usuário autenticado e os IDs de destinatário informados, inclusive usuários inativos. O stream autentica ao abrir e não revalida uma conexão já estabelecida após desativação. Identificar consumidores da criação, definir se haverá concessão/escopo adicional e como encerrar streams revogados, preservando o EventSource da Web e os emissores internos. Encerrar com a política registrada e testes de compatibilidade. A documentação e as provas locais não dependem dessa decisão. [Contrato observado](api/notifications.md)

## H-11

- [ ] **Concessões dos ajustes manuais do Resultado Diário.** Pendente · mantenedor e responsável pelo Financeiro.
- Identificar os perfis que consultam, ajustam valores e fecham a competência. Definir a política para exibir a ação e autorizar a gravação, considerando que a Web verifica `dre:editar-valores` e o PUT exige `dre:consolidar`. Encerrar com a decisão e testes de compatibilidade para os perfis afetados. [Contrato observado](api/daily-result-edit-values.md)

Mantenha o ID ao atualizar uma ação. Registre a decisão ou evidência com data e link para o PR, ADR ou registro operacional. Para credenciais, registre apenas a finalidade, o nome da configuração e o local seguro indicado para provisionamento.
