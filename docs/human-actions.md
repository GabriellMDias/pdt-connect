# Ações humanas

Registre aqui decisões do mantenedor, configurações com acesso externo e validações que dependem de pessoas ou ambientes específicos. A fundação de engenharia pode seguir para revisão com as ações abaixo em aberto. Execute primeiro a preparação que estiver ao alcance da equipe.

A documentação viva pode ser gerada e validada localmente sem ação humana ou credenciais. As ações abaixo continuam condicionais às próximas fases; não bloqueiam a consolidação dos guias e dos catálogos. Não há pedido de acesso a produção nesta rodada.

Os contratos HTTP e a jornada do Dicionário também possuem fixtures próprias, sem acesso externo. H-03 continua aplicável à homologação com aparelhos e integrações representativas, não aos testes locais descartáveis.

## H-01

- [x] **Política de checks no GitHub.** A [CI do PR 11](https://github.com/GabriellMDias/pdt-connect/actions/runs/46694897673) passou com a revisão de dependências. A [CI da `main`](https://github.com/GabriellMDias/pdt-connect/actions/runs/46697777224) passou após a integração em `0e648a7`.
- Em 2026-12-15, a [regra efetiva da `main`](https://github.com/GabriellMDias/pdt-connect/rules/28439777) exigia `PDT required gate` do GitHub Actions com a branch atualizada e bloqueava exclusão e force push. [Escopo e política](ci.md#revisão-de-dependências-e-política-do-mantenedor)

### Histórico da validação

- Preparação em 2026-11-30. O repositório público tem revisão de dependências habilitada, alertas e PRs de segurança do Dependabot, varredura de segredos e proteção de push. A primeira execução do PR de adaptação confirmou os perfis no GitHub e identificou uma falha de lint na fixture Web. [PR de adaptação](https://github.com/GabriellMDias/pdt-connect/pull/11) · [Primeira execução](https://github.com/GabriellMDias/pdt-connect/actions/runs/46541126655)
- A segunda execução aprovou a Web e bloqueou o PR por avisos de dependências, esgotamento do heap do Jest da API e timeout no teste de navegador do Editor de Relatórios. Os pares de pacote e versão sinalizados com severidade alta ou crítica no lockfile pnpm também aparecem entre as entradas removidas dos lockfiles npm. A revisão segue ativa para orientar a correção. [Segunda execução](https://github.com/GabriellMDias/pdt-connect/actions/runs/46542701108)
- O perfil da API passou no GitHub com as 127 suítes Jest divididas em dois processos. O timeout recorrente no Editor de Relatórios levou à sincronização do teste com o timer do atalho de salvar antes de liberar a resposta sintética. [Execução com API aprovada](https://github.com/GabriellMDias/pdt-connect/actions/runs/46545395102)
- A ocorrência do GitGuardian no teste de upgrade do PostgreSQL foi verificada no commit de origem. O trecho insere dados sintéticos em banco descartável. O check passou após a classificação como falso positivo. Os avisos de `image-size` motivaram a atualização isolada do Metro para Mobile e Display. [Validação após a triagem](https://github.com/GabriellMDias/pdt-connect/actions/runs/46630769656) · [Revisão de dependências](ci.md#revisão-de-dependências-e-política-do-mantenedor)
- O gate apontou Zod 3 no Chromium BiDi do Puppeteer 24. A troca isolada para Zod 4 alterou o erro do parser BiDi. Os source maps dos bundles npm 157.0.8103-0, 158.0.8127-123 e 160.0.8195-0 ainda identificavam Zod 4.6.5 embutido. A correção remove a ponte BiDi que as aplicações não usam. [Revisão de dependências](ci.md#revisão-de-dependências-e-política-do-mantenedor)
- Após a correção do SheetJS da Web, a revisão do GitHub apontou `tmp` 0.2.5 no ExcelJS da API e um segundo aviso na 0.2.6. O lockfile fixa 0.2.7 e o workflow continua exigindo a revisão sem exceções de advisories. [Check de 0.2.5](https://github.com/GabriellMDias/pdt-connect/actions/runs/46691977240/job/142801558215) · [Check de 0.2.6](https://github.com/GabriellMDias/pdt-connect/actions/runs/46693025877/job/142805619363)

- A [consolidação local de 2026-11-16](validation/2026-11-16-foundation-consolidation.md) aprovou os seis perfis, incluindo o portal e o isolamento do build de produto.

## H-02

- [ ] **Público e acesso do portal.** Pendente · mantenedor do PDT Connect.
- O [portal local](living-documentation.md#portal-local) já está disponível em `/docs` durante o desenvolvimento Web. Antes de ampliar o acesso além da máquina local, decidir o público, a hospedagem interna e se o escopo inclui chamadas à API. Encerrar com o escopo registrado e a verificação de acesso e isolamento do build.

## H-03

- [ ] **Ambiente e aparelhos para homologação.** Condicional · mantenedor e operação.
- Com o responsável pelo fechamento, confirmar a grafia e o percentual de [provisão de Secos](api/parameters.md#percentual-de-secos) antes de atualizar. Em homologação, conferir a quebra de uma competência aberta com vendas e perdas e a leitura de outra já fechada. Não registrar valores reais no repositório.
- Na atualização dos [parâmetros protegidos](api/parameters.md#segredos-e-falhas), confirmar com os responsáveis se algum cliente externo usa os GETs administrativos para obter credenciais. Verificar login no Sankhya e acesso ao Drive em homologação autorizada. Registrar o resultado sem valores sensíveis e avaliar a rotação se houver evidência de exposição anterior.
- Na homologação de rateios, conferir tabelas e permissões dos recibos da [importação Sankhya](api/cost-center-imports.md#preparação-e-compatibilidade) e da [criação manual](api/cost-center-types.md#preparação-e-compatibilidade), outros geradores de IDs e cópias antigas sem vínculo. Confirmar o encaminhamento de `Idempotency-Key` pelo proxy a todas as instâncias da API. Verificar se algum cliente externo combina [troca de vínculo](api/cost-center-types.md#vínculo-com-o-vrmaster-na-edição) com sincronização no mesmo PATCH. Ensaiar a retomada com os dois bancos em ambiente isolado.
- Em uma cópia representativa, comparar os rateios manuais dos dois bancos por tipo, centro, loja e percentual. Identificar listas parciais e centros cadastrados apenas no PDT. Validar a [correspondência de nível 3](api/cost-center-types.md#correspondência-dos-centros-no-vrmaster) antes de autorizar correções históricas. Conferir as permissões da [nova tabela de pendências](api/cost-center-types.md#preparação-e-compatibilidade) e o reenvio com o serviço de e-mail isolado.
- Quando um teste da [etapa 7](implementation-plan.md) exigir dependências representativas, indicar o ambiente isolado, os dados permitidos e a disponibilidade de coletor e Android TV. Encerrar com os cenários executados e suas evidências, incluindo recuperação ou upgrade quando aplicável.
- No coletor, usar o [roteiro de transmissão](applications/mobile/background-transmission.md#roteiro-de-aparelho-real) para conferir a retomada pelo worker nativo e a credencial do aparelho. O [ensaio local de Balanço](validation/2026-11-13-mobile-outbox-replay.md) já cobre o reenvio após a perda da resposta HTTP.
- Com builds Mobile assinados em ambiente isolado, seguir o [roteiro de atualização no coletor](applications/mobile/android-build.md#verificar-a-atualização-no-coletor). Registrar a troca de publicação, a resposta da interface durante a verificação, a reabertura do instalador e a preservação dos dados locais.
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
- Uma concessão administrativa ativa associada a qualquer loja permite consultar o catálogo e as concessões de outro usuário. O PATCH exige `permissions:editar`, também sem limitar a loja. Definir se essa administração deve continuar global ou ter alcance por loja, considerando os operadores existentes. Preservar a leitura própria na Web e a sincronização Mobile. Encerrar com a decisão e testes da política escolhida. A validação e a ordenação dos lotes não mudam esse alcance. [Contrato observado](api/permissions.md)
- A prova de 2026-11-18 verificou o mesmo limite no cadastro de parâmetros: `parameters:consultar` e `parameters:editar` não restringem a loja consultada ou alterada. Incluir esse domínio na decisão de alcance administrativo, preservando os consumidores internos e a edição global autorizada. [Contrato de parâmetros](api/parameters.md)
- Se houve exclusão de lojas antes da [restrição da FK](api/stores.md#exclusão-com-permissões-vinculadas), revisar as concessões globais potencialmente afetadas com o responsável pelos acessos. Comparar com histórico autorizado antes de alterar qualquer concessão. A migration preserva os registros e não identifica quais acessos globais foram intencionais.
- Se a [verificação dos parâmetros](api/parameters.md#atualização-e-registros-históricos) indicar divergências, confirmar com o responsável pela configuração a loja de origem e o valor que deve prevalecer. Um código reutilizado não comprova a origem do registro.

## H-10

- [ ] **Criação de notificações e duração da autorização SSE.** Pendente · mantenedor e responsável pela identidade.
- O POST atual aceita qualquer usuário autenticado e os IDs de destinatário informados, inclusive usuários inativos. O stream autentica ao abrir e não revalida uma conexão já estabelecida após desativação. Identificar consumidores da criação, definir se haverá concessão/escopo adicional e como encerrar streams revogados, preservando o EventSource da Web e os emissores internos. Encerrar com a política registrada e testes de compatibilidade. A documentação e as provas locais não dependem dessa decisão. [Contrato observado](api/notifications.md)

## H-11

- [ ] **Concessões dos ajustes manuais do Resultado Diário.** Pendente · mantenedor e responsável pelo Financeiro.
- Identificar os perfis que consultam, ajustam valores e fecham a competência. Definir a política para exibir a ação e autorizar a gravação, considerando que a Web verifica `dre:editar-valores` e o PUT exige `dre:consolidar`. Encerrar com a decisão e testes de compatibilidade para os perfis afetados. [Contrato observado](api/daily-result-edit-values.md)

Mantenha o ID ao atualizar uma ação. Registre a decisão ou evidência com data e link para o PR, ADR ou registro operacional. Para credenciais, registre apenas a finalidade, o nome da configuração e o local seguro indicado para provisionamento.
