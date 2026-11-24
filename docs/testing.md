# Validação reproduzível

Teste a fronteira que pode revelar o defeito: regras puras nos testes locais, integridade/transações no PostgreSQL real, rotas/validação/permissões no HTTP e interação nos componentes reais do navegador. A estratégia adapta os princípios de teste do Orion aos runners existentes do PDT: Jest, Node Test Runner e Puppeteer.

A entrada geral agora é `pnpm validate`, com [perfis de CI reproduzíveis](ci.md). Os comandos especializados abaixo continuam disponíveis.

## Comandos na raiz

Após `pnpm install --frozen-lockfile`, use Node 24 para as ferramentas abaixo. Docker deve estar disponível para contratos HTTP e jornadas com API. Os testes Web usam o Chromium administrado pelo Puppeteer ou o binário selecionado pelo runner.

| Comando | Evidência |
| --- | --- |
| `pnpm test:api --runInBand` | Suíte unitária existente da API, sem iniciar o AppModule |
| `pnpm test:contracts` | OpenAPI parciais e sondas de saúde. Verifica JSON por schema, arquivos por bytes/headers, frames SSE e efeitos em infraestrutura descartável |
| `pnpm --filter ./apps/api exec node --test test/health.http.cjs` | Sondas da API em manutenção, falha de login PostgreSQL, recuperação e limite de espera |
| `pnpm test:journey:dictionary` | Jornada dos componentes React/MUI reais, CSS PDT, login na API, importação, curadoria e atualização no PostgreSQL |
| `pnpm test:journey:daily-result` | Jornada de fechamento mensal com a página real, permissões, pendência fiscal, confirmação, recarga e estorno no PostgreSQL |
| `pnpm test:components` | Tipos e 50 cenários de navegador: 29 dos dez exemplos Web e 21 nas fixtures de exclusão, estado do MultiSelect, teclado e foco, sem API/banco |
| `pnpm --filter ./apps/web run test:documentation` | Navegação local, busca por área, páginas de todas as tabelas, OpenAPI e exemplos isolados no Chromium |
| `pnpm --filter ./apps/web run test:documentation:build` | Inspeção do artefato de produto e rejeição de imports do conteúdo interno e dos exemplos |
| `pnpm test:mobile-sync:postgres` | 24 cenários de recibos, concorrência, estoque e recuperação, incluindo reenvio da outbox entre SQLite, HTTP e PostgreSQL |
| `pnpm --filter ./apps/api run test:backup:integration` | Coordenação entre instâncias e restauração do banco migrado e dos arquivos de um pacote criptografado |
| `pnpm test:display:continuity` | Quatro cenários de ativação, falhas e retomada no cache do Display com arquivos e SQLite descartáveis |
| `pnpm docs:check` e `pnpm docs:test` | Referências atualizadas, completude, exports, contratos declarados e navegação |
| `pnpm docs:postgres16` | Comparação do catálogo físico com PostgreSQL 16 descartável |
| `pnpm test:database:upgrade` | Evolução do PostgreSQL da API desde as migrations da release `v1.1.2`, com dados sintéticos e verificação de histórico |

## Infraestrutura descartável

`scripts/testing/postgres.cjs` cria um contêiner PostgreSQL 16 exclusivo, com nome e credencial aleatórios, porta aleatória em `127.0.0.1` e banco `pdt_test_<uuid>`. Não recebe URLs externas nem lê `.env`. A identidade do banco é conferida antes do uso. Apenas o ID do contêiner criado pelo processo é removido no `finally`.

Os testes HTTP e a jornada executam **`prisma migrate deploy` sobre as migrations versionadas**, usando `prisma.disposable.config.ts`. A API usa uma role de runtime sem privilégios de DDL; os adapters de introspecção usam outra role, somente leitura, com verificação obrigatória de privilégios. Usuários, concessões, tabelas externas e registros são sintéticos. Todas as variáveis de conexão/JWT usadas pela aplicação são selecionadas pela fixture e restauradas ao terminar. Não há acesso ao VRMaster existente. As [sondas HTTP de saúde](operations/api-health.md) entram no mesmo perfil.

O runner HTTP limita a quatro arquivos concorrentes porque cada arquivo provisiona seu PostgreSQL e aplica as migrations. O limite evita que a expansão da suíte aumente o pico de inicializações simultâneas no Docker.

Os cenários não ficam silenciosamente ignorados quando Docker ou Chromium falta. Eles falham, preservando a distinção entre teste executado e pré-requisito ausente. Não usar o antigo padrão de carregar `.env` e iniciar AppModule para um teste genérico: seus hooks podem registrar jobs e acessar integrações reais.

Quando a fronteira exige dois bancos, `createDatabase(purpose)` cria apenas um nome derivado da identidade aleatória da própria fixture; não aceita URLs ou nomes de ambientes existentes. O helper verifica a identidade e fecha os clientes dos bancos adicionais antes de remover seu contêiner. A finalidade tem formato restrito e não admite traversal.

O [ensaio de upgrade](database/README.md#evolução-do-postgresql-da-api) usa a mesma fixture em duas etapas. Em clone raso que não contém o commit histórico, execute `git fetch origin tag v1.1.2` e repita o teste.

## Primeiro fluxo protegido: Dicionário de Dados

- Autenticação por e-mail/senha e JWT reais, sem bypass do administrador; bloqueio de sessão inválida, usuário inativo e concessões insuficientes.
- Consulta versus manutenção, DTOs, conversão de filtros, identificadores permitidos, códigos HTTP existentes e serialização das respostas.
- Prévia sem escrita, importação child-first, FK composta, proteção de credenciais, conflito de importação duplicada e rejeição de campos inexistentes.
- Preservação de IDs e curadoria durante refresh, indisponibilidade/restauração de FK e reexecução da sincronização Prisma.
- Falha SQL induzida depois do início da gravação aninhada, rollback sem entidade parcial e retry bem-sucedido. A role de catálogo também rejeita escrita no próprio banco.
- No navegador, os componentes `IntrospectionImportModal` e `DataDictionaryEntityEditor`, o cliente HTTP e os controles compartilhados são os reais. O host de teste fornece sessão e montagem; o shell, a página de login e a navegação global ficam fora desta jornada de feature.

A jornada encaminha as requisições do Chromium por Node para seu servidor HTTP de loopback e este para a API real. Isso permite execução em Windows gerenciado onde o Chromium não alcança loopback diretamente. Os corpos das respostas vêm do servidor e do banco, sem respostas simuladas. A origem é restrita à fixture. A conexão TCP direta do Chromium não é objeto desta prova. Interações usam cliques reais e aguardam o alvo ficar desobstruído, inclusive durante transições e notificações.

Em falha de navegador, a captura fica em `.temp/dictionary-journey.png`, ignorada pelo Git e contendo apenas a fixture sintética. Não reaproveite esse harness com credenciais ou dados reais.

## Administração de dispositivos Mobile

O segundo domínio cobre [sete operações administrativas](api/mobile-device-administration.md), com JWT de usuário e concessões independentes de consulta, administração, sessões, auditoria e provisionamento legado. A fixture monta apenas o controller e o serviço reais dessa área, reutilizando a autenticação e o bootstrap do Dicionário sem executar seus hooks de sincronização de catálogo.

Os oito cenários verificam escopo sobre todas as lojas, proteção de dispositivos ocultos e sem loja, filtros/DTOs, revisão obsoleta, normalização e descarte de campos extras, revogação legada sem body, repetição, recuperação de bloqueio, encerramento de credenciais e auditoria sanitizada. Uma falha SQL após a mutação e antes da auditoria comprova rollback; o retry posterior usa a mesma revisão. A role de runtime não recebe DDL: somente a conexão administradora da fixture instala e remove a restrição temporária.

`test/support/authenticated-application.cjs` mantém a composição real de login/JWT, Prisma, guards e HTTP usada pelos testes. `test/support/openapi-contract.cjs` verifica respostas com Ajv diretamente contra os schemas exportados, sem relaxar nulls ou substituir respostas. Objetos anuláveis usam composição explícita no OpenAPI 3.0; os testes aceitam null/objeto válido e rejeitam objetos incompletos e tipos errados. [Semântica OpenAPI](https://spec.openapis.org/oas/v3.0.3.html#schema-object)

A prova não inclui registro/refresh de credencial do coletor, sync no ERP, aparelhos, UI completa ou todos os conflitos simultâneos de transações serializáveis. Os testes da Web e Mobile existentes continuam sendo comandos distintos. [Evidências](validation/2026-11-13-mobile-device-contracts.md)

## Credenciais de dispositivo Mobile

O [contrato de registro e rotação](api/mobile-device-credentials.md) possui nove cenários HTTP com serviços reais e PostgreSQL descartável. A suíte verifica escopo de operador, validação, reemissão, expiração, reuso de refresh, JWT de dispositivo e configurações públicas. Duas requisições simultâneas ao endpoint de rotação comprovam um único sucessor e o bloqueio da família reutilizada. Os testes consultam as tabelas e a auditoria para conferir a ausência do material secreto em texto puro. [Evidência e limites](validation/2026-11-13-mobile-device-credentials.md)

## Seções compartilhadas de menu

O [contrato das seções de menu](api/launcher-menu.md) acrescenta sete cenários HTTP com login, guards, serviço e PostgreSQL 16 reais. Verifica consulta por JWT, manutenção por permissões alternativas, alcance global, chaves, ordenação, DTOs/nulls, hierarquia, dados legados e exclusão bloqueada por filhos e lançadores desabilitados. A exportação Swagger é determinística e não abre conexões. A prova não executa relatórios/dashboards nem comprova integridade concorrente entre checagem e exclusão. [Evidência](validation/2026-11-18-launcher-menu.md)

## Própria conta

O [contrato de conta](api/account.md) acrescenta seis cenários HTTP com login, serializer, serviço, bcrypt e PostgreSQL 16 reais. Verifica perfil sem hash, identidade resolvida pelo guard, erros sem efeitos, troca de senha/versão, continuidade do JWT comum, repetição/espaços e rejeição SQL com retry. A fixture usa somente credenciais sintéticas; o ensaio não certifica sessões Mobile/integrações ou o modal Web completo. [Evidência](validation/2026-11-18-account.md)

## Notificações e SSE

Sete cenários do [contrato de notificações](api/notifications.md) usam login, serviço, Prisma/PostgreSQL reais e conexões SSE de loopback, com e-mail desativado no parâmetro da fixture. Verificam isolamento, paginação, JSON livre, rollback aninhado, leitura/exclusão e frames de eventos. O parser de teste observa a conexão real; um evento posterior funciona como barreira de ordenação para provar ausência de eventos de outro usuário e ausência de replay, sem espera arbitrária. Uma conexão aberta continua após desativação; uma nova é recusada. O ensaio não testa SMTP real ou espera o ping de 25 segundos. [Evidência](validation/2026-11-18-notifications.md)

## Releases Android do Mobile

Seis cenários verificam as rotas administrativas e públicas com Multer, JWT, PostgreSQL e arquivos reais em ambiente descartável. O cliente Mobile consulta os metadados em loopback. A verificação cobre destaque, fallback por data, mudança de bytes entre chamadas a `latest`, intervalos do Express e falha após mover o arquivo. A homologação de assinatura e instalação requer APK e aparelho próprios. [Contrato](api/mobile-releases.md) · [Evidência](validation/2026-11-19-mobile-releases.md)

## Exemplos de componentes Web

Os [exemplos verificáveis](components/README.md#exemplos-verificáveis) são consumidores reais dos componentes, com imports, estado local e props checados por TypeScript. Puppeteer usa React, MUI e o CSS PDT compilado pelo mesmo helper dos testes de dashboard; não substitui componentes, estilos nem callbacks por implementações paralelas. O carregamento de GIF/SVG é local/embutido. Requests de API ou destinos externos falham explicitamente.

Cada cenário abre e fecha sua própria página, evitando que um modal deixado por uma falha contamine outros cenários. Cliques aguardam hit-testing, e nomes acessíveis de campos/dialog são consultados pela árvore de acessibilidade do Chromium. Estados de envio, input/select, política de fechamento do diálogo, loader, tabela, tema e viewport estreito são exercitados. A checagem de tipos pertence ao perfil Web; o navegador pertence à integração, onde a CI já seleciona Chrome. [Comandos](ci.md)

Os exemplos de ConfirmModal e NotificationDetailsModal acrescentam seis cenários: cancelamento sem confirmação, bloqueio durante loading, falha/retry, ausência de item, texto/datas e fechamento. São consumidores reais com respostas locais explícitas, sem simular transporte ou efeitos de negócio. A prova delimita as diferenças de foco/Escape frente às implementações MUI e não as trata como acessibilidade completa. [Guia](components/dialogs.md) · [Evidência](validation/2026-11-18-living-modal-examples.md)

A prova não usa banco e não substitui as jornadas HTTP/feature. Não é auditoria de acessibilidade completa nem teste de todas as tabelas ou diálogos do produto. [Evidência e limites](validation/2026-11-13-component-examples.md)

O [MultiSelect](components/multi-select.md) acrescenta quatro cenários com seleção local, teclado, seleção única e páginas remotas sintéticas. O ensaio confere renderização virtual dentro do Popover, contagem de linhas montadas, seleção ausente da página, lote local/remoto, limite, erro, retry e rolagem para a página seguinte. O consumidor de dashboard tem uma asserção antes da primeira busca para impedir regressão da lista inicialmente vazia. Seu teste existente usa respostas HTTP sintéticas; não comprova o backend de opções. [Evidência](validation/2026-11-17-multi-select.md)

Três cenários em `multi-select-state.fixture.tsx` alteram a prop `disabled` com o menu em uso, fora das demonstrações do portal. Verificam fechamento inline/portal, preservação de seleção/busca, reabertura explícita, conclusão tardia de carga e erro/retry. O runner só muda props e conclui I/O sintética; os controles usam cliques/teclas reais. A fixture tipada e seu protocolo privado ficam fora do produto. Isso não comprova cancelamento ou coordenação HTTP do consumidor. [Contrato](components/multi-select.md#contrato-controlado) · [Evidência](validation/2026-11-17-multi-select-disabled.md)

Dois cenários do exemplo verificam lote/limpeza por Enter e Espaço; dois da mesma fixture de estado verificam carga, falha/retry e lote remoto por teclado nos modos inline/portal. O runner conclui apenas I/O sintética. Os testes conferem contagem de callbacks e seleção preservada, inclusive ID fora das páginas, sem alterar handlers ou controles para permitir a ativação. O portal executa lote/limpeza pelo teclado no iframe. A coordenação de requisições mantém avaliação própria. [Evidência](validation/2026-11-18-multi-select-actions.md)

A navegação das opções verifica foco DOM por setas/Tab, seleção nativa por Enter/Espaço, salto de linhas desabilitadas e hover sobre outra opção. Dois cenários adicionais da fixture de estado percorrem a janela virtual até a última das 240 opções, nos modos inline/portal, e verificam filtro, vazio e seleção preservada. O ensaio anterior à correção falhou ao esperar foco na opção fora do DOM. A prova usa teclado real e CSS do produto; não certifica leitores de tela ou restauração de foco ao fechar/desativar. [Evidência](validation/2026-11-18-multi-select-focus.md)

O fechamento do MultiSelect tem um cenário do exemplo para Escape na busca, opção e botão auxiliar, reabertura e clique externo. Três cenários adicionais da fixture de estado conferem retorno ao gatilho após seleção única por Enter/Espaço inline/portal e preservação do foco escolhido pelo consumidor inline. O portal também verifica Escape no iframe. A prova anterior à correção perdeu o foco na seleção única inline; desativação e leitores de tela continuam dependentes da composição consumidora. [Evidência](validation/2026-11-18-multi-select-dismiss-focus.md)

A confirmação do [GridForm](components/grid-form.md#exclusão-e-acessibilidade) tem dois cenários de nome/descrição modal, foco inicial em Cancelar, Enter sem exclusão, Tab/Shift+Tab, Escape, retorno à origem, tema e backdrop em viewport estreito. Os cenários anteriores continuam verificando exclusão recusada e concluída. O portal exercita a mesma confirmação no iframe e preserva o registro ao cancelar. A prova não certifica leitor de tela. [Evidência](validation/2026-11-17-confirm-dialog.md)

Três cenários em `grid-form-delete.fixture.tsx` controlam Promises de exclusão/recarga e a prop do gate, com registros sintéticos. Os controles do diálogo continuam sendo acionados por cliques e teclado; o runner apenas conclui/rejeita o I/O sintético. Verificam uma chamada durante todo o intervalo, bloqueio de fechamento, preservação após falha, retry explícito e gate revogado depois da abertura. A fixture é checada por TypeScript e bloqueada no build de produto, sem integrar o catálogo de exemplos do portal. [Contrato e limites](components/grid-form.md#exclusão-e-acessibilidade) · [Evidência](validation/2026-11-17-grid-form-delete.md)

O [exemplo GridForm](components/grid-form.md) acrescenta quatro cenários com o componente real: carga/falha/retry/vazio, criação e edição com Promise pendente e rejeitada, confirmação/cancelamento/erro de exclusão e gates por linha combinados com busca/ordenação e envio por teclado. Os callbacks usam dados em memória e controles explícitos para concluir ou rejeitar operações, sem relógio arbitrário para presumir a conclusão. O ensaio não comprova autorização HTTP, exportações nem acessibilidade da confirmação própria. [Evidência do GridForm](validation/2026-11-16-grid-form.md)

Dois cenários do exemplo verificam Tab/Espaço/Enter, foco visível, estado selecionado e gates de linha/read-only. Dois da fixture `grid-form-keyboard.fixture.tsx` verificam 23 registros paginados, ordem/filtro e controles nativos dentro das células. Os eventos usam teclado real; o runner não altera tabIndex nem dispara os handlers da linha. A fixture tipada permanece fora do portal e do produto; o portal usa o exemplo existente para selecionar uma linha por teclado no iframe. [Contrato](components/grid-form.md#exclusão-e-acessibilidade) · [Evidência do teclado](validation/2026-11-18-grid-form-keyboard.md)

Três cenários em `grid-form-focus.fixture.tsx` verificam o fallback na região nomeada ao criar/editar, Tab para o primeiro campo, prioridade de autofocus/foco externo e montagem direta sem solicitação de foco. O consumidor da fixture usa autofocus nativo ou layout effect próprio; o runner observa foco e contagem de mutações sem chamar o handler do GridForm. O portal confere o mesmo fallback no iframe. [Evidência do foco](validation/2026-11-18-grid-form-focus.md)

Três cenários adicionais na mesma fixture verificam retorno à região nomeada da grade por cancelamento e após escrita/recarga, com Promises concluídas manualmente. Conferem falha de escrita com retry e foco externo escolhido ao cancelar ou durante cada fase pendente. O protocolo privado só conclui/rejeita I/O sintética, sem restaurar foco pelo teste. O exemplo e o portal verificam cancelar, foco na grade e Tab na busca. Foco após exclusão/reconsulta ou perda do gate segue avaliação própria. [Evidência do retorno](validation/2026-11-18-grid-form-return-focus.md)

## Transmissão Mobile e estoque

`pnpm test:mobile-sync:postgres` usa `apps/api/test/jest-postgres.config.cjs`, separado da suíte unitária. Os 21 cenários antigos que dependiam de `localhost/pdt_audit` e eram ignorados sem `PDT_AUDIT_PG_URL` foram movidos para `test/mobile-sync.postgres.spec.ts`. O perfil de integração local/CI executa esse comando obrigatoriamente. Docker ausente produz falha, sem skip ou escolha de um banco externo.

A fixture aplica migrations no PDT e cria um banco ERP independente no mesmo contêiner. Concessões são lidas pelo Prisma real. Somente a conexão administradora prepara as tabelas sintéticas e executa explicitamente `PdtConnectBootstrapService`, sem AppModule ou jobs. Os serviços usam uma role com DML, sem CREATE nos schemas de produto. Os resets afetam exclusivamente os schemas do banco ERP criado por esse teste, preservando o PDT migrado.

Os recibos usam o bootstrap real: `receipt_id` é TEXT, ao contrário do UUID da antiga cópia manual do teste. Locks e savepoints vêm do PostgreSQL 16 real. Os testes confirmam bloqueio por backend/lock observado, em vez de deduzir sucesso de uma espera fixa. Barreiras e tarefas concorrentes são liberadas/aguardadas em `finally` para que a limpeza também funcione em falha.

A suíte inclui um cenário com a engine Mobile, SQLite em disco e o endpoint autenticado em loopback. A resposta perdida depois do commit força o reenvio do mesmo evento ao reabrir o banco local. O teste consulta os dois lados para conferir o recibo, o efeito único e o progresso. A homologação em aparelho e ERP representativo segue o [guia da transmissão](applications/mobile/background-transmission.md#roteiro-de-aparelho-real). [Evidência da suíte PostgreSQL](validation/2026-11-13-mobile-sync-reliability.md) · [Evidência do reenvio](validation/2026-11-13-mobile-outbox-replay.md)

## Continuidade do PDT Display

O perfil Display executa a sincronização existente com um servidor HTTP sintético em loopback. Arquivos e SQLite permanecem no mesmo diretório durante a reabertura da fixture, o que permite verificar o estado que o player recebe após uma falha e um retry. O teste compartilha o adaptador SQLite com a geração do dicionário e exercita o DDL e as transações do próprio aplicativo. [Cenários e limites](applications/display/content-continuity.md)

## Contratos do dispositivo PDT Display

`pnpm test:contracts` executa oito cenários do [ciclo de pareamento](api/display-pairing.md), com login de operador, permissões, DTOs, guards e `DisplayService` reais. A fixture aplica migrations em PostgreSQL 16 descartável. Os controllers conservam a ordem do módulo para que as rotas estáticas da TV precedam a rota administrativa `:id`.

O teste verifica renovação e expiração, segredo de sessão, consumo único do código, permissões distintas, entrega repetida da mesma credencial e heartbeat. O unlink com versão obsoleta preserva o estado; o unlink válido recusa a credencial anterior e mantém o Display lógico e a associação de playlist. Duas requisições de vínculo só são liberadas depois de ambas chegarem ao lock observado no PostgreSQL; uma vence e outra recebe conflito. O rate limit recusa a segunda instalação antes de gravá-la, e o estado persistido consultado contém hashes em lugar dos segredos emitidos.

O cliente `apps/pdt-display/src/display/display-api.ts` faz pareamento, consulta e heartbeat contra o servidor de loopback. Apenas sua URL de configuração é substituída. As respostas das três operações da TV são confrontadas com o OpenAPI parcial; os efeitos das operações administrativas são conferidos por assertions HTTP e SQL. O teste da exportação verifica também os schemas de entrada, objetos de telemetria preenchidos, enums e nulls. SecureStore, hook React, reprodução e controle remoto seguem a homologação de aparelho. [Evidência](validation/2026-11-16-display-pairing.md)

A [consulta de configuração](api/display-configuration.md) acrescenta sete cenários HTTP com o cliente real da TV. O ensaio confere o Display autorizado pela credencial, edição administrativa, validação sem escrita parcial, versões concorrentes, limpeza de localização com playlists e alteração do nome da loja na mesma revisão. Uma revogação é injetada por transação na fixture entre o guard e a atualização condicional do serviço; a consulta aguarda a escrita e recebe `401`. As duas edições concorrentes também são observadas bloqueadas na linha antes da liberação. As tarefas e transações são encerradas em `finally`. [Evidência e limites](validation/2026-11-16-display-configuration.md)

O [contrato de conteúdo](api/display-content.md) acrescenta oito cenários para manifesto, mídia e imagens. O ensaio usa serviços reais, arquivos temporários e um banco ERP sintético separado, com a mesma estrutura mínima usada pelos testes SQL de produtos e uma role somente leitura. A API fornece o manifesto e os downloads à sincronização real da TV, que ativa e reabre arquivos/SQLite. Revogar SELECT no ERP após invalidar o cache de snapshot comprova a continuidade de mídia e a preservação dos produtos ACTIVE. Acesso por outra TV, associação inativa, versão, ETag, Range e integridade de arquivo são conferidos no HTTP. [Evidência](validation/2026-11-16-display-content.md)

`test/support/display-application.cjs` compartilha os controllers, o serviço e operadores sintéticos entre os ensaios do Display. Provedores fora do fluxo em teste recebem o stub da fixture. Para conteúdo, as imagens sintéticas já em cache dispensam a chamada à Mobilesim. O HTTP mantém validação, autenticação e persistência reais.

`apps/pdt-display/test/support/content-fixture.cjs` mantém o servidor sintético dos testes de continuidade e aceita opcionalmente a API real em `http://127.0.0.1:<porta>/api`. Rejeita destinos remotos e credenciais na URL; usar a API real impede configurar respostas sintéticas no mesmo ensaio. Os arquivos e o SQLite são temporários e removidos após fechar as conexões.

A consulta de clima usa um segundo servidor HTTP de loopback para simular o provedor. A fixture mantém Axios, serviço de parâmetros, vínculo e cliente da TV reais. Os cenários cobrem isolamento de localização, chave global mascarada na leitura administrativa, cache compartilhado, TTL e contingência nos limites exatos, erros normalizados e timeout de transporte. A função de cache da TV recebe a observação real da API para provar o descarte por cidade e idade. [Contrato](api/display-weather.md) · [Evidência](validation/2026-11-16-display-weather.md)

O diagnóstico administrativo percorre o heartbeat pelo cliente da TV, a persistência do snapshot e as consultas reais do cliente Web. Verifica `displays:consultar`, IDs físicos e lógicos, estados sem observação e após desvínculo, limites de armazenamento, precisão dos bytes e ausência de segredos nas duas respostas. [Contrato](api/display-admin.md) · [Evidência](validation/2026-11-16-display-admin.md)

Os testes de cadastro, configuração e pareamento também validam as respostas administrativas contra o OpenAPI. A exclusão usa um trigger sintético no PostgreSQL descartável para falhar ao apagar o cadastro e verificar rollback dos registros dependentes. A repetição pelo cliente HTTP da Web verifica contagens, preservação do catálogo e revogação da credencial da TV. [Evidência](validation/2026-11-16-display-admin-writes.md)

## Playlists associadas ao Display

Seis cenários HTTP cobrem guard, validação de agenda, escopo, ordenação, revisões, rollback e dois pedidos concorrentes de associação. Prisma e PostgreSQL executam os locks e as restrições reais. O ensaio dedicado de posições em PGlite continua como regressão complementar. [Contrato](api/display-playlists.md) · [Evidência](validation/2026-11-19-display-playlists.md)

## Catálogo de mídias e playlists

Seis cenários HTTP verificam as 12 operações com Multer real, arquivos efêmeros e PostgreSQL. Cobrem permissões, limites de upload, deduplicação, prévia por bytes com intervalos e revalidação, paginação, ordem dos itens, rollback e exclusão com vínculos. [Contrato](api/display-media.md) · [Evidência](validation/2026-11-19-display-media.md)

## Listas de produtos vinculadas ao Display

Seis cenários HTTP cobrem as concessões, disponibilidade, vínculo, ordem, atividade e desvinculação da lista. Os testes usam Prisma e PostgreSQL reais e verificam o serviço de snapshot, incluindo a revisão independente e o filtro de listas e vínculos ativos. As listas vazias do cenário de snapshot dispensam acesso a ERP e imagens. [Contrato](api/display-product-listing-assignments.md) · [Evidência](validation/2026-11-19-display-product-assignment.md)

## Cadastro de listas de produtos do Display

Seis cenários HTTP cobrem 12 rotas. O PostgreSQL descartável abriga o PDT e um banco ERP sintético separado, com role de leitura para o SQL real. Os testes verificam indisponibilidade após seleção, falha de leitura, confirmação e rollback na troca de loja, restrição de exclusão e prévia com arquivo em cache local. [Contrato](api/display-product-listing-catalog.md) · [Evidência](validation/2026-11-19-display-product-catalog.md)

## Releases do PDT Display

O ensaio usa controllers, permissões, Prisma, Multer e armazenamento reais com banco migrado e diretório temporário próprios. Oito cenários exercitam os canais, rascunhos, publicação, arquivos, cache e exclusão. Uma restrição PostgreSQL instalada pela conexão administradora induz falha após mover o arquivo. O teste confere rollback do destaque e remoção da APK final. Os cenários também observam arquivos temporários após rejeições do DTO e deixam o diretório descartável a cargo da fixture.

O cliente da TV usa a API de loopback com vínculo e credencial reais. Seu parser e a checagem de tamanho/SHA-256 validam os metadados e bytes transferidos. As APKs da fixture são bytes sintéticos. Instalação, assinatura, atualização em TV, proxy/CDN e falhas concorrentes de upload têm verificação própria. [Contrato](api/display-releases.md) · [Evidência](validation/2026-11-16-display-releases.md)

## Tipos de rateio e efeitos entre bancos

Os [tipos de rateio](api/cost-center-types.md) têm nove cenários HTTP no mesmo comando de contratos. A fixture cria um segundo banco ERP com as três tabelas mínimas usadas pelo SQL real de `CostCentersService`. JWT, concessões, Prisma, `PgService` e notificações internas são reais; e-mail e Sankhya externos são bloqueados. O ensaio verifica percentual/participação, conversões existentes, nulls legados, retorno vazio na consulta ausente, exclusão recusada por FK e permissões independentes.

As importações ampliam essa estrutura ERP e exercitam o adapter real do Sankhya contra um servidor sintético em loopback. Os testes verificam acesso, agrupamento, itens nulos, sessão do provedor, cópia do tipo de referência, repetição e gravações parciais nos dois bancos. [Contrato](api/cost-center-imports.md) · [Evidência](validation/2026-11-16-cost-center-imports.md)

Uma FK inválida demonstra o rollback da edição local. Um CHECK temporário no ERP causa falha depois do commit PDT e de um primeiro item externo: a prova confere o estado parcial, conflito no POST repetido e convergência por PATCH depois de corrigir a causa. Outro cenário registra o item local cujo centro não tem correspondência ERP. O teste preserva essas fronteiras; coordenação distribuída e a homologação do ERP completo requerem trabalho próprio. [Evidência](validation/2026-11-16-cost-center-types.md)

## Cadastro do Resultado Diário

O contrato HTTP cobre concessões, configuração por tipo de linha, desativação lógica, opções da DRE em ERP sintético de leitura e rollback da restauração. O ensaio executa o módulo real de seed com a role PDT descartável para comprovar que a inicialização preserva a configuração existente. Apuração, exclusões contábeis e interface têm suítes próprias. [Contrato](api/daily-result-config.md) · [Evidência](validation/2026-11-19-daily-result-config.md) · [Validação da feature](features/daily-result.md#validação-local)

## Consolidação do Resultado Diário

Nove cenários HTTP verificam integração fiscal incompleta, simulação somente leitura, precedência da situação explícita, estorno com valores preservados e reconsolidação com novas exceções. Quatro cenários observam bloqueios no PostgreSQL para conferir a ordem entre ajuste, confirmação e estorno. A fixture usa PostgreSQL 16 para Prisma e o SQL fiscal e contábil do VRMaster, com totais operacionais sintéticos. [Contrato](api/daily-result-consolidation.md) · [Regressão concorrente](validation/2026-11-24-daily-result-monthly-writes.md) · [Cobertura original](validation/2026-11-19-daily-result-consolidation.md)

`pnpm test:journey:daily-result` usa a mesma base e o host de navegador compartilhado com o Dicionário. Monta a página e seus modais com o CSS do produto e o provedor real de autenticação. O shell é fornecido pelo teste. A jornada verifica o acesso de consulta, a recuperação da pendência fiscal, o cancelamento sem escrita, a confirmação e o estorno após recargas da página. Em falha, a captura sintética fica em `.temp/daily-result-journey.png`. O perfil de integração executa a jornada. [Evidência de navegador](validation/2026-11-19-daily-result-journey.md)

## Ajustes manuais do Resultado Diário

Sete cenários HTTP com Prisma e PostgreSQL 16 verificam as concessões, as células calculadas, o efeito de registros ausentes ou duplicados, a auditoria e a situação mensal inferida. Uma restrição temporária na tabela de auditoria força uma falha após gravar valores, comprovando o rollback do lote. O cenário concorrente observa os bloqueios no PostgreSQL e confere uma única linha criada, o valor anterior correto na auditoria e a conclusão de um PUT para outra loja durante a espera. [Contrato](api/daily-result-edit-values.md) · [Concorrência](validation/2026-11-19-daily-result-edit-concurrency.md) · [Cobertura original](validation/2026-11-19-daily-result-edit-values.md)

## Detalhamento do Resultado Diário

Seis cenários HTTP cobrem a rota fixa e a parametrizada, a escolha mensal da fonte, a precedência do estorno, rateios, termos negativos, exclusões e a falha de leitura do ERP. A fixture combina a situação gravada no PostgreSQL do PDT, SQL contábil real em ERP sintético e valores operacionais controlados pelo teste. [Contrato](api/result-line-details.md) · [Evidência](validation/2026-11-19-result-line-details.md)

## Apuração do Resultado Diário

Sete cenários HTTP conferem permissões, intervalos parciais, estimativas de embalagem e despesas, distribuição do centro `0`, precedência do estorno e leitura direta dos valores gravados. A fixture usa Prisma e as cinco consultas operacionais reais em um segundo PostgreSQL. Um registro estornado à meia-noite UTC do primeiro dia do mês fica fora do histórico de embalagem em `America/Sao_Paulo` e em `UTC`. O teste revoga a leitura de vendas para provar a falha na apuração e a disponibilidade da consulta gravada. [Contrato](api/dre-results.md) · [Regressão](validation/2026-11-19-dre-packaging-timezone.md) · [Cobertura original](validation/2026-11-19-dre-results.md)

## Comparativo de vendas

O comparativo da Gestão a Vista usa o controller, o serviço e o SQL reais sobre um segundo PostgreSQL descartável. Os nove cenários HTTP conferem JWT, permissões, coerção dos filtros, acesso a lojas além da concessão, soma das vendas, agrupamento, indicadores, períodos completos, ano bissexto e transbordamento de mês. A role ERP possui somente leitura e as linhas das três tabelas são comparadas antes e depois das consultas. [Contrato](api/cost-center-comparative.md) · [Evidência](validation/2026-11-17-cost-center-comparative.md)

## Executor SQL Sankhya

Os nove cenários do executor SQL usam parâmetros persistidos em PostgreSQL descartável, o serviço de parâmetros e o adapter HTTP reais. O provedor sintético em loopback é compartilhado com os testes de importação. O ensaio confere entrada, acesso anônimo, precedência do cookie, fallback da sessão, mapeamento dos resultados, erros, burst limit e falha de logout. O SQL é registrado pela fixture. [Contrato](api/sankhya-query.md) · [Evidência](validation/2026-11-17-sankhya-query.md)

## Departamentos e importação mercadológica

Os dez cenários HTTP de departamentos usam JWT, controller, serviço, Prisma e SQL reais. O segundo banco mantém uma hierarquia VRMaster sintética com role de leitura. Um trigger na fixture PDT interrompe o lote depois de um upsert confirmado para demonstrar a gravação parcial e a conclusão após retirar a causa. Os testes também conferem o ID zero para centros ausentes, a sequência automática, colisão de chave, coerção numérica e falhas de FK e null. [Contrato](api/departments.md) · [Evidência](validation/2026-11-17-departments.md)

## Lojas e opções dos seletores

Os onze cenários HTTP de lojas usam JWT, guards, serviço, Prisma e SQL reais. A fixture ERP possui somente leitura e mantém `loja` e `fornecedor` sintéticos. Os testes distinguem as permissões do cadastro das opções por código, inclusive concessões inativas e globais. Conferem nulls, unicidade concorrente, conversão de IDs, mudança de chave com cascata, exclusão recusada por dependência restritiva e concessão que passa a global por `ON DELETE SET NULL`.

A importação é interrompida por trigger após uma nova loja confirmada e repetida depois de remover a causa. O ensaio confere a preservação do nome/CNPJ/estado local, os CNPJs numéricos e textuais, origem removida e perda de SELECT sem escrita no ERP. O portal verifica o link direto para opções. Os estados visuais dos seletores foram revisados no código e mantêm verificação de navegador própria como evolução. [Contrato](api/stores.md) · [Evidência](validation/2026-11-17-stores.md)

## Despesas e pré-despesas

Os dez cenários HTTP usam autenticação, controller, serviço, Prisma e PostgreSQL 16 reais. Verificam o acesso global sem concessões nomeadas, a interceptação da listagem de pré-despesas pela rota de ID e a criação recusada pelo campo `apportionments`. Pais e rateios são comparados antes/depois das falhas. Para exercitar leitura, edição e exclusão, os registros são criados diretamente na fixture; isso não é prova de criação pelo HTTP.

Os testes conferem coerções numéricas, datas com/sem horário, nulls, campos descartados, tipos inativos e exclusão recusada por rateio existente. Os schemas distinguem a consulta de despesa com loja expandida das outras respostas escalares. O portal verifica o link direto para a listagem bloqueada, junto da explicação do `400`. [Contrato](api/expenses.md) · [Evidência](validation/2026-11-17-expenses.md)

## Permissões de usuário

Os dez cenários HTTP verificam catálogo ativo, JWT/guards reais, leitura própria/administrativa, visão global/lojas, habilitação/repetição e revogação isolada por escopo. Incluem FKs, códigos inválidos/inativos/repetidos, nulls e campos ausentes no PATCH parcial. A fixture preserva as permissões criadas pelas migrations e usa dados sintéticos próprios para as asserções.

Uma trigger recusa a segunda inserção do lote: o ensaio confere rollback integral no PostgreSQL e retry após remover a causa. A exportação OpenAPI ocorre com conexão/listen bloqueados, é determinística e rejeita o antigo schema de strings/array externo. O portal confere o link direto para o PATCH. A prova não cobre concorrência entre escritores, o conjunto de PATCHs paralelos do Salvar Web nem o cache Mobile em aparelho. [Contrato](api/permissions.md) · [Evidência](validation/2026-11-17-permissions.md)

## Parâmetros da aplicação

Os onze cenários HTTP usam autenticação, guards, serviço, Prisma e PostgreSQL reais. Conferem permissões independentes, fallback/query, tipos e JSON escalar/null, escrita por escopo, unicidade sequencial, máscara dos dois segredos reconhecidos e preservação após falha SQL. Exercitam também JSON legado inválido e a exclusão de loja que remove a FK sem mudar tenantKey. Não há chamadas a provedores nem valores de parâmetros reais.

A exportação OpenAPI é determinística, com conexão/listen bloqueados. Seus schemas distinguem ausência de valor, JSON null, BOOL textual e o body textual obrigatório. O portal verifica a listagem e a explicação do mascaramento. A prova não cobre a jornada Web, precisão acima dos limites de Number ou concorrência de escritores. [Contrato](api/parameters.md) · [Evidência](validation/2026-11-18-parameters.md)

## Recuperação de backup

O perfil de integração executa o [ensaio de recuperação](operations/backup-restore.md#validação-reproduzível) no mesmo tipo de PostgreSQL 16 descartável usado pelas demais suítes. O CLI de recuperação recebe um pacote sintético e usa `pg_restore` no contêiner da fixture. A suíte verifica também os locks de manutenção entre instâncias independentes. [Evidência e limites](validation/2026-11-13-backup-recovery.md)

## Base e limites

A revisão de 2026-11-12 encontrou 12 testes antigos que apenas esperavam `toBeDefined()` e falhavam por providers Nest ausentes. Eles foram removidos como scaffolds sem cenários. O antigo E2E de `Hello World`, que inicializava o AppModule real, foi substituído pelos contratos isolados. Centros de custo, tipos de rateio, suas importações ERP e comparativo agora têm cenários reais. Outros cadastros e integrações Sankhya ainda pedem cobertura própria conforme risco e mudanças.

A base de 2026-11-12 tinha **880 testes unitários aprovados e 21 ignorados**, conforme a [evidência histórica](validation/2026-11-12-http-contracts.md). Os 21 agora pertencem à suíte PostgreSQL obrigatória acima. Os testes unitários, de contratos/HTTP, navegador e PostgreSQL mantêm comandos próprios e compõem os perfis canônicos.

Uma criação limpa de banco não comprova upgrade de todas as versões instaladas. Mobile, Display, assinatura de APK, recuperação de backup e integrações externas mantêm seus cenários e pré-requisitos próprios. A CI está preparada localmente, com execução remota pendente; portal e homologação em aparelhos continuam no [plano](implementation-plan.md).
