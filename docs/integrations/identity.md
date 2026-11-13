# Identidade PDT Connect para sistemas internos

## Decisão e compatibilidade

O PDT é a autoridade de credenciais e autorização. O consumidor redireciona a pessoa
ao **PDT**, recebe um código de uso único e o troca no backend, com autenticação de
cliente e PKCE S256, por um token opaco limitado a `identity:read`. Nenhuma senha é
coletada pelo consumidor. O contrato é interno, versionado, com fluxo de código e
PKCE; não é um provedor OpenID Connect completo (não há discovery, ID token ou refresh token).

A escolha evita entregar a senha do usuário ao consumidor, conforme a orientação
atual da [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html#section-2.4).
A consulta autenticada ao servidor emissor segue o princípio de manter a validação
no PDT, também usado em [token introspection](https://www.rfc-editor.org/rfc/rfc7662.html).
Os endpoints e o formato abaixo são próprios do PDT; não se apresentam como RFC 7662.

Revisão do fluxo existente:

- `POST /api/auth/login` aceita `login` (e-mail ou login VRMaster) ou o campo legado
  `email`. A resolução de login consulta o ERP por SQL parametrizado; a senha é
  comparada por bcrypt no PDT. Usuário ativo e vínculo `codigoUsuarioVrMaster` são obrigatórios.
- O resultado continua `{ accessToken }`, com JWT interno de 90 dias e claim
  `userId`. Status HTTP, mensagens, assinatura e prazo existentes foram preservados.
- `JwtStrategy` consulta o usuário a cada requisição, rejeitando usuário ausente,
  inativo ou sem vínculo VRMaster. O fallback legado `?token=` e
  `GET /api/auth/validate` com resposta vazia continuam funcionando nos endpoints atuais.
- `PermissionsGuard` aplica ALL/ANY sobre permissões ativas no banco. `id=0`
  tem bypass. Sua lista simplificada no principal JWT não representa os escopos completos.
- `UserPermission.storeId=null` é grant global; números são grants por loja.
  `Permission.useStorePermission` sinaliza o uso de escopo. O catálogo inclui
  permissões estáticas e códigos gerados por Reports/Dashboards; permissões inativas
  não são consideradas pelo guard central nem pelo novo contrato.
- Serviços de domínio também verificam lojas e regras de negócio. Por exemplo,
  Consumo verifica grants globais ou da loja; filtros de lojas e parâmetros de
  Reports consideram `useStorePermission`. O contrato não substitui essas verificações.
- Há um fluxo separado de sincronização offline mobile que transporta hashes.
  Esse fluxo não é utilizado nem exposto pelos endpoints de integração.

Não foram alterados JWTs, guards de autorização atuais, cadastro/senha, sincronização
mobile nem o IA-MNS. A única adição aos usuários é `identitySubject`: UUID permanente,
preenchido na migration inclusive para usuários existentes e para o admin `id=0`.
Um novo cadastro recebe outro UUID, mesmo se um operador reutilizar um ID numérico.
As APIs de cadastro não aceitam editar o subject. Não altere esse campo diretamente no banco.

## Habilitação pelo administrador

Sem `PDT_IDENTITY_CLIENTS`, o fluxo permanece desabilitado, todos os consumidores
são negados e a limpeza agendada não consulta a tabela de sessões.

1. Execute `pnpm run db:migrate:api` no ambiente de implantação. A migration adiciona
   `User.identitySubject` e `IntegrationSession`; não recria usuários nem altera senhas/grants.
   Não execute a migration em produção antes da revisão e do backup operacionais usuais.
2. Defina `PDT_IDENTITY_ISSUER` com uma URL HTTPS permanente e exclusiva da instalação
   (por exemplo, a origem pública do PDT). Não mude o issuer depois de criar vínculos.
   Homologação e produção devem ter issuers distintos.
3. Cadastre cada backend consumidor em `PDT_IDENTITY_CLIENTS` (JSON):

```json
[
  {
    "id": "ia-mns",
    "name": "IA-MNS",
    "secretSha256": "<SHA256_HEX_DE_64_CARACTERES_DO_SEGREDO_DO_CLIENTE>",
    "redirectUris": ["https://ia-mns.example/integrations/pdt/callback"]
  }
]
```

Gere um segredo aleatório com pelo menos 32 bytes. Guarde **apenas o SHA-256 em hex
minúsculo** no PDT e o segredo original no cofre de configuração do backend consumidor.
Esse segredo é exclusivo da integração e não é `JWT_SECRET`, senha de usuário ou
credencial de banco. IDs duplicados, hashes inválidos, callbacks sem HTTPS, fragmentos
ou credenciais na URL e issuer inválido impedem a inicialização quando configurado.
Callbacks são comparados literalmente, incluindo path, query e barra final; não há
wildcards. Ao remover/rotacionar um consumidor, reinicie todas as instâncias do PDT.
As chaves/configuração não têm uma tela administrativa nesta versão.

4. Disponibilize o build Web e API sob a mesma origem PDT HTTPS. O proxy deve servir
   a SPA em `/integrations/authorize`, encaminhar `/api/*`, aplicar limites de
   requisições aos endpoints de login/autorização/troca, e omitir credenciais,
   códigos e tokens de logs/APM. O callback IA-MNS também deve excluir sua query dos logs.
5. Faça o ensaio completo em homologação com as URLs reais. A implementação e os
   testes automatizados não aplicam migrations nem criam clientes no ambiente real.

## Fluxo do consumidor

1. No backend IA-MNS, gere `state` aleatório (base64url de 32 bytes) e `code_verifier`
   aleatório (43 a 128 caracteres de `[A-Za-z0-9._~-]`). Guarde ambos em uma sessão
   pendente curta, vinculada ao navegador, com cookie Secure/HttpOnly/SameSite=Lax.
   Calcule `code_challenge = BASE64URL(SHA256(code_verifier))`, sem padding.
2. Redirecione o navegador para:

```text
https://<pdt>/integrations/authorize?client_id=ia-mns&redirect_uri=<CALLBACK_URL_ENCODED>&state=<STATE>&code_challenge=<CHALLENGE>&code_challenge_method=S256
```

O PDT valida o consumidor e callback antes de mostrar o login. A pessoa usa o login
PDT existente e confirma **Continuar**; uma sessão PDT existente também pode ser
utilizada. O browser chama `POST /api/auth/integrations/authorize` com o JWT PDT no
header Bearer e os mesmos parâmetros em JSON. Esse endpoint não aceita JWT na query.
O consumidor não recebe esse JWT nem a senha. O PDT retorna ao callback cadastrado:

```text
https://<ia-mns>/integrations/pdt/callback?code=<CODIGO>&state=<STATE>&iss=<ISSUER>
```

3. No callback, valide `state` contra a sessão pendente, valide `iss` contra o issuer
   fixo configurado e consuma a sessão pendente uma vez. Rejeite callback inesperado
   antes de chamar o PDT. Não aceite issuer, host PDT ou destino de retorno fornecido
   pelo callback como configuração confiável. Remova a query da URL após processar.
4. Pelo backend, faça `POST /api/auth/integrations/token`:

```http
X-PDT-Client-Id: ia-mns
X-PDT-Client-Secret: <SEGREDO_EXCLUSIVO_DO_CLIENTE>
Content-Type: application/json

{"code":"<CODIGO>","redirect_uri":"<CALLBACK_EXATO>","code_verifier":"<VERIFIER_DA_SESSAO>"}
```

Resposta HTTP 200:

```json
{"accessToken":"<TOKEN_OPACO>","tokenType":"Bearer","expiresIn":300,"scope":"identity:read"}
```

O código vence em **60 segundos** e só uma troca pode vencer, inclusive em
requisições concorrentes e múltiplas instâncias. Cliente, callback e PKCE devem
coincidir. O token vence em **5 minutos**, é vinculado ao consumidor e só permite
consulta/revogação deste contrato. Não funciona como JWT em outras APIs PDT.
Não há renovação automática: após expirar, reinicie o fluxo com novo state/PKCE.

5. Chame `GET /api/auth/integrations/identity` com os dois headers de cliente e
   `Authorization: Bearer <TOKEN_OPACO>`. O PDT valida o token e consulta status e
   permissões atuais no banco. Exemplo:

```json
{
  "contractVersion": 1,
  "issuer": "https://pdt.example",
  "subject": "37c261ad-a457-49c5-b578-456a1cc127d3",
  "audience": "ia-mns",
  "authenticated": true,
  "evaluatedAt": "2026-10-03T12:00:00.000Z",
  "user": {
    "id": 7, "name": "Pessoa", "email": "pessoa@example",
    "activeStatus": true, "mobileEnabled": false, "codigoUsuarioVrMaster": 44
  },
  "authorization": {
    "superAdmin": false,
    "permissions": [
      {"code":"sales:read","global":false,"stores":[1,3],"useStorePermission":true},
      {"code":"users:consultar","global":true,"stores":[],"useStorePermission":false}
    ]
  }
}
```

`sales:read` é apenas ilustrativo; use os códigos reais retornados pelo PDT.
Vincule/crie a conta IA-MNS de forma atômica pela chave única **(issuer, subject)**.
Não use e-mail, nome, ID VRMaster ou ID numérico PDT como chave de vínculo. Não há
necessidade de pré-cadastro IA-MNS. O ID numérico e vínculo ERP são referências
operacionais, e `mobileEnabled` é uma flag específica do mobile.

Não há endpoint para listar usuários arbitrários: a consulta só retorna a pessoa
vinculada ao token. Usuário ausente/inativo, sem vínculo VRMaster, troca de senha
(`credentialVersion` diferente), token expirado/revogado ou consumidor incorreto
produzem **401**, sem identidade. Solicitações/DTOs inválidos produzem **400**.
A identidade válida sempre tem `activeStatus=true`; 401 deve bloquear/invalidar
o vínculo de sessão de integração. Erros de infraestrutura são erros, nunca concessões.

## Semântica da autorização e capacidades futuras do agente

- `permissions` contém somente códigos ativos concedidos no instante `evaluatedAt`.
  A lista vazia significa que a pessoa está autenticada e não possui grants.
- `global=true` indica grant explícito com `storeId=null`; vale para todas as lojas
  às quais a operação se aplica. `stores` contém IDs concedidos, únicos e ordenados.
  Grant global e grants por loja podem coexistir, como no cadastro atual.
- `global=false` com `useStorePermission=true` limita aquela permissão aos IDs de
  `stores`. Não faça uma união de lojas entre permissões para conceder outro código.
- `useStorePermission=false` identifica permissão sem escopo de loja no catálogo.
  Preserve os grants recebidos e não transforme grant local em global. A regra de
  uma operação de domínio continua sendo aplicada pelo PDT; há serviços legados
  que verificam lojas diretamente. O contrato entrega os grants/flags reais e não
  promete uniformizar todas as regras de domínio.
- `superAdmin=true` e grant `code="*", global=true, stores=[]` representam o bypass
  real de `id=0`, inclusive sem UserPermission cadastrada. Fora dele, a ausência de
  um código significa acesso negado por aquele código.
- Remover grants ou inativar uma permissão aparece na próxima consulta; o token
  não carrega uma cópia congelada de permissões. Inativação/exclusão do usuário,
  perda do vínculo VRMaster e mudança de senha invalidam códigos/tokens pendentes.
  A política de validade dos JWTs antigos continua a existente: troca de senha não
  revoga automaticamente todas as sessões legadas de 90 dias.

O IA-MNS poderá mapear capacidades aos códigos PDT e às lojas recebidas. Deve
consultar novamente antes de decisões sensíveis e falhar fechado se não conseguir
validar identidade; não manter autorização indefinida na sua sessão local. Uma
consulta é um retrato, não uma garantia contra mudança entre consulta e execução.
Operações futuras devem ser autorizadas novamente **pelo PDT** no momento da execução.
Este token não concede execução de ferramentas nem acesso às APIs operacionais;
delegação de operações requer um contrato próprio em trabalho posterior.

## Segurança, revogação e operação

O segredo interno de JWT, hashes de senha e credenciais dos bancos ficam no PDT.
A consulta usa um `select` explícito e não lê senha, timestamps/versionamento de
credenciais ou outros dados internos para construir o payload de identidade.
Códigos/tokens têm 256 bits aleatórios e apenas seus SHA-256 são persistidos.
PKCE protege a troca de um código interceptado; chave de cliente e vínculo de
audience impedem uso por outro consumidor. Não envie chave/token em query string,
frontend IA-MNS, localStorage IA-MNS ou logs. Valide certificados TLS no consumidor.
Responses do contrato incluem `Cache-Control: no-store`.

Para encerrar uma sessão, `POST /api/auth/integrations/revoke` com os mesmos headers
de cliente e Bearer token remove a sessão; a próxima consulta recebe 401. Um
consumidor não pode revogar tokens de outro. Sessões expiradas são eliminadas pelo
scheduler a cada hora; múltiplas instâncias podem fazer a limpeza com segurança.
Não há cache de usuários/grants no contrato nem armazenamento de senha no novo fluxo.

## Validação reproduzível

```powershell
pnpm --filter "./apps/api" run test:integration-identity
pnpm --filter "./apps/web" run test:integration-identity
pnpm --filter "./apps/web" run test:ia-mns
(cd apps/api && pnpm exec jest --runInBand src/ia-mns)
pnpm run build
pnpm run lint:api
pnpm run lint:web
pnpm run lint:mobile
pnpm --filter "./apps/api" run test --runInBand
```

Os testes HTTP usam Nest, pipes/guards/JWT reais e persistência simulada; verificam
login legado, PKCE, callbacks, replay/concorrência, client binding, escopos, status,
credenciais, isolamento de tokens, revogação e schema Swagger. O teste de bootstrap
usa o scheduler real com o intervalo da IntegrationService e verifica que recarregar
scripts remove apenas jobs `dbscript:`, preservando os intervalos/crons de outros
módulos. `SchedulerRegistry.getIntervals()` retorna uma lista de nomes, enquanto
`getCronJobs()` retorna um Map; tratar intervalos como Map fazia o bootstrap falhar
quando havia um intervalo registrado. O teste de migration
executa SQL real em PostgreSQL embutido PGlite, incluindo subjects de usuários
existentes, unicidade, cascade e consumo condicional concorrente. O browser test
usa React/Chromium reais com transporte simulado. Não equivalem a um ensaio de
integração com o IA-MNS ou PostgreSQL/proxy de produção.

Verificação em 03/10/2026:

| Gate | Resultado |
| --- | --- |
| Identidade/autenticação/usuários/permissões/bootstrap | 10 suites, 66 testes aprovados |
| Migration em PGlite | Aprovada |
| Fluxo React/Chromium | Aprovado, incluindo recuperação de sessão expirada |
| Prisma validate e builds API/Web | Aprovados; Web mantém aviso de bundle grande |
| Lint dos arquivos alterados | Aprovado |
| Lint global API/mobile | Aprovado, com 28/1 warnings em arquivos legados |
| Lint global Web | 21 erros e 1 warning em arquivos não alterados |
| Jest global API, em série | 113 suites/755 testes aprovados; 12 suites/12 testes falharam; 1 suite/13 testes ignorados |

As 12 falhas globais são testes legados de centros de custo, despesas, departamentos,
lojas, comparativo e SNK que instanciam services sem os providers Prisma/Pg/Http
necessários. Os respectivos arquivos não foram alterados. O repositório inteiro
não está com todos os gates verdes; as validações específicas deste contrato passaram.
Em 03/10/2026, a migration `20261003090000_integration_identity` foi aplicada ao
PostgreSQL local configurado para desenvolvimento; `prisma migrate status` confirmou
o banco atualizado. API e Web foram executadas, e a sessão existente no Chrome foi
usada para verificar Home, listagem de usuários, consulta de grants na tela de
permissões e listagem de scripts agendados. Não ocorreram novos erros no console ou
no log da API durante esse acesso. Não foram configuradas credenciais de consumidores
nem realizada implantação em produção. A migration deve ser aplicada também nos
demais ambientes antes de executar o novo Prisma Client: sem ela, consultas legadas
ao model User também falham com P2022 por ausência de `identitySubject`.

## Tela IA-MNS no PDT Connect

O IA-MNS implementa este contrato e também pode ser aberto **dentro** do PDT, na
tela **IA-MNS** do menu, sem novo login. A tela apenas hospeda o frontend oficial
do IA-MNS (superfície `/embed/pdt`) num iframe e responde ao seu pedido de
identidade; conversas, permissões e regras do IA-MNS ficam no IA-MNS.

- **Permissão:** `ia-mns:acessar` controla o menu e a rota `/ia-mns`. Ela não
  concede nada dentro do IA-MNS, que aplica a própria autorização.
- **Parâmetros** (Configurações → Parâmetros → IA-MNS, globais): `IA_MNS_URL`
  (origem do IA-MNS, HTTPS, sem caminho nem barra final), `IA_MNS_CLIENT_ID` e
  `IA_MNS_REDIRECT_URI` (o cliente e um callback cadastrados em
  `PDT_IDENTITY_CLIENTS`). A migration `20261006120000_ia_mns_host` e o seed criam
  a permissão e os parâmetros.
- **API:** `GET /api/ia-mns/host` (JWT e `ia-mns:acessar`, `no-store`) devolve
  origem, endereço embutido, cliente e callback. Recusa com 503 parâmetros vazios,
  origem que não seja HTTPS (HTTP só em loopback, para desenvolvimento) ou
  cliente/callback fora de `PDT_IDENTITY_CLIENTS`.
- **Ponte v1:** o iframe pede uma prova com `{ v: 1, type: "ia-mns:auth-request",
  requestId, provider: "pdt", state, code_challenge }`. A tela aceita apenas
  mensagens do próprio iframe vindas da origem configurada, chama o
  `POST /api/auth/integrations/authorize` existente com o JWT da sessão e o
  cliente/callback **dos parâmetros** (nunca valores do iframe) e devolve somente
  `code`, `state` e `iss`. Sessão PDT inválida responde `pdt_login_required`;
  outras falhas, `host_error`. O iframe usa `referrerpolicy="no-referrer"`.
- **Tema:** o IA-MNS segue o tema claro/escuro do PDT. A tela abre o iframe com
  `?theme=light|dark` (a classe `dark` do elemento raiz) e envia
  `{ v: 1, type: "ia-mns:host-theme", theme }` ao carregar e a cada troca de tema,
  somente para a origem do IA-MNS.
- **No IA-MNS:** `PDT_EMBED_ORIGIN` é a origem do PDT, e a política
  `frame-ancestors` de `/embed/pdt` deve permitir essa origem. Se o proxy do PDT
  definir CSP, `frame-src` deve permitir a origem do IA-MNS.

No fluxo embutido o callback não é visitado; ele só vincula o código ao cliente.
Por isso um IA-MNS local em HTTP pode registrar a forma HTTPS do seu callback, e
o IA-MNS oferece "Entrar com PDT Connect" na própria URL somente quando o
callback está na sua origem.

Em 06/10/2026 a tela foi validada localmente com o PDT (API e Web) e um IA-MNS
locais: o administrador do PDT abriu o IA-MNS sem novo login, a Pessoa e o
vínculo foram criados no primeiro acesso, a conversa funcionou e a recarga levou
à mesma Pessoa; código reutilizado, de outro fluxo, expirado ou com issuer
diferente, sessão PDT inválida e callback não cadastrado foram recusados. Para
esse ensaio a API rodou sobre uma cópia do banco local com jobs e scripts
desativados e com `PDTCONNECT_BOOTSTRAP=false`, porque o ambiente local aponta
para o banco ERP: a inicialização normal executa DDL nesse banco e registra os
agendamentos habilitados. A homologação em HTTPS e a produção continuam
pendentes.
