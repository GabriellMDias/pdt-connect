> Registro histórico preservado. As conclusões descrevem a revisão original; confira o comportamento vigente no código e nos [guias atuais](../catalog.md). Não execute procedimentos antigos sem essa revisão.

# Análise técnica para administração web de dispositivos mobile

> Data da auditoria: 28/07/2026  
> Escopo: análise estática do checkout atual do PDT Connect.  
> Resultado desta etapa: somente este relatório; nenhuma tela, rota, migration, model ou regra funcional foi alterada.

## Convenções deste relatório

- **Fato encontrado**: comportamento confirmado no código atual.
- **Lacuna**: dado, regra ou fluxo que não existe, é insuficiente ou tem semântica diferente da desejada.
- **Proposta**: recomendação para uma implementação futura; não representa comportamento já existente.
- Os nomes `MobileDevice`, `MobileDeviceStore`, `MobileDeviceRefreshToken` e `MobileDeviceAuditEvent` referem-se aos models Prisma no banco configurado por `DATABASE_URL`.
- A tabela `pdtconnect.mobile_event_receipts`, usada pelos logs de transmissão mobile, é acessada por outra conexão (`PgService`) e não deve ser confundida com `MobileDeviceAuditEvent`.
- Nenhum valor real de token, hash, secret, credencial offline ou arquivo de ambiente foi lido ou reproduzido neste documento.

## 1. Resumo executivo

**Fato encontrado.** As quatro tabelas investigadas formam a identidade e a credencial de sincronização de uma instalação do app, e não uma sessão de usuário mobile tradicional:

- `MobileDevice` representa uma instalação identificada por um UUID local (`installationId`), seu estado e o escopo de lojas;
- `MobileDeviceStore` representa as lojas **autorizadas para o dispositivo**, não a loja atualmente selecionada no app;
- `MobileDeviceRefreshToken` mantém a cadeia rotativa das credenciais do dispositivo;
- `MobileDeviceAuditEvent` registra eventos server-side de cadastro, reemissão, autenticação, bootstrap, sincronização e revogação.

O código atual já oferece uma base útil para um MVP de consulta:

- status `ACTIVE`, `REVOKED` e `BLOCKED`;
- data de cadastro, última atividade e última chamada de sincronização;
- plataforma, versão do app, model informado e origem do cadastro;
- lojas atualmente autorizadas;
- contagem e estado derivado das credenciais de refresh;
- timeline técnica por dispositivo;
- revogação administrativa transacional e restrita por loja.

Entretanto, os seguintes conceitos **não existem no servidor** ou não têm a semântica que uma tela administrativa normalmente esperaria:

- usuário atualmente logado no aparelho;
- histórico confiável de usuários que usaram o aparelho;
- loja atual selecionada no app;
- fabricante, versão do sistema operacional e build instalado;
- push token e seu estado;
- IP, user agent, último uso e motivo de revogação de uma sessão;
- origem/ator/histórico das alterações de `MobileDeviceStore`;
- resultado, origem, loja e versão do app como colunas estruturadas de auditoria;
- retenção ou limpeza de tokens expirados e eventos antigos.

Há três achados que precisam ser tratados como decisões de segurança antes de expor ações administrativas:

1. `POST /api/mobile/devices/register` é público e, quando `storeIds` chega vazio, associa a nova instalação a **todas as lojas ativas**. Quando IDs são informados, basta que sejam lojas ativas; não há código de enrollment ou aprovação prévia.
2. Uma tentativa de usar qualquer refresh token já rotacionado, revogado ou marcado como reutilizado bloqueia o dispositivo inteiro. Isso inclui a possibilidade de uma tentativa atrasada após revogação administrativa ou uma corrida legítima entre dois contextos de execução.
3. `MobileDeviceAuditEvent.details` é JSON sem schema. Os conteúdos atuais não incluem tokens, mas não existe uma barreira estrutural que impeça uma futura gravação indevida.

**MVP recomendado.** Criar futuramente uma listagem e uma página dedicada de detalhes, inicialmente somente para consulta, com lojas autorizadas, status, datas, metadados disponíveis e uma visão sanitizada da credencial. A segunda etapa deve adicionar a timeline paginada. Revogação, reativação e encerramento de sessões devem vir depois de contratos de autorização por loja, motivo obrigatório, idempotência e auditoria administrativa.

Evidências principais:

- `apps/api/prisma/schema.prisma`;
- `apps/api/src/mobile-device/mobile-device.service.ts`;
- `apps/api/src/mobile-device/mobile-device.controller.ts`;
- `apps/api/src/mobile-device/device-jwt.strategy.ts`;
- `apps/api/src/mobile-device/device-sync.controller.ts`;
- `apps/mobile/src/features/device-auth/services/device-credential.service.ts`;
- `apps/mobile/src/features/auth/store/use-auth-store.ts`;
- `apps/mobile/src/database/migrations/017-device-auth-and-offline-users.ts`;
- `apps/web/src/pages/configuracoes/mobile-sync-logs/MobileSyncLogsPage.tsx`.

## 2. Escopo analisado

### 2.1 Incluído

- schema Prisma e as migrations que criaram/evoluíram as quatro tabelas;
- módulo NestJS de dispositivos, controllers, DTOs, guards, strategy e testes;
- rotação, revogação, reuso, bootstrap e sincronização autenticada por dispositivo;
- logs operacionais em `pdtconnect.mobile_event_receipts`, por serem uma fonte adjacente relevante;
- identidade local, SecureStore, SQLite, login online/offline, logout, loja atual e sincronização no app;
- rotas, páginas e componentes web relacionados a mobile, permissões e padrões administrativos;
- viabilidade funcional, segurança, performance, arquitetura, endpoints e plano de evolução.

### 2.2 Não incluído

- consulta a dados reais de produção ou contagem de registros;
- leitura de `.env`, secrets ou credenciais;
- execução do app em aparelho;
- implementação ou alteração funcional;
- definição final de políticas de LGPD, retenção, enrollment ou suporte operacional, que dependem de validação humana.

### 2.3 Limitação importante

As conclusões de volume são arquiteturais. Sem uma consulta ao banco em execução, não é possível afirmar quantos dispositivos, tokens ou eventos já existem. O código, porém, permite identificar os pontos de crescimento, a ausência de retenção e os índices disponíveis.

## 3. Arquivos e módulos encontrados

| Área | Arquivos principais | Papel encontrado |
| --- | --- | --- |
| Models | `apps/api/prisma/schema.prisma` | Models, relações, enums e índices |
| Migrations | `apps/api/prisma/migrations/20260714120000_mobile_device_auth/migration.sql` | Criação inicial, permissão, FKs e índices |
| Migrations | `apps/api/prisma/migrations/20260714160000_auto_mobile_device_registration/migration.sql` | Cadastro automático, binding e origem |
| Migrations | `apps/api/prisma/migrations/20260714201107/migration.sql` | `provisionedByUserId` passa a `ON DELETE SET NULL` |
| API de dispositivo | `apps/api/src/mobile-device/mobile-device.module.ts` | Registra controllers, service, JWT de dispositivo e guard |
| API de dispositivo | `apps/api/src/mobile-device/mobile-device.controller.ts` | Provisionamento, registro, token e revogação |
| API de dispositivo | `apps/api/src/mobile-device/mobile-device.service.ts` | Regras centrais e todos os acessos Prisma das quatro tabelas |
| DTOs | `apps/api/src/mobile-device/dto/*.ts` | Validação de registro, provisionamento, rotação e cursor |
| Autenticação | `apps/api/src/mobile-device/device-jwt.strategy.ts` | Valida JWT curto, status, instalação, versão e lojas atuais |
| Autenticação | `apps/api/src/mobile-device/device-auth.guard.ts` | Guard Passport `device-jwt` |
| Rate limit | `apps/api/src/mobile-device/device-registration-rate-limit.guard.ts` | Limite em memória por IP e `installationId` |
| Sync autenticado | `apps/api/src/mobile-device/device-sync.controller.ts` | Bootstrap, outbox e catálogos autenticados pelo dispositivo |
| Testes | `apps/api/src/mobile-device/mobile-device.service.spec.ts` | Evidencia hashes, concorrência, revogação, reuso e escopo |
| Testes | `apps/api/src/mobile-device/device-jwt.strategy.spec.ts` | Evidencia invalidação por status e `tokenVersion` |
| Sync operacional | `apps/api/src/mobile-sync/mobile-sync*.ts` | Ingestão, idempotência, recibos e logs operacionais |
| Banco auxiliar | `apps/api/src/db/pg/pdtconnect.bootstrap.service.ts` | Cria `pdtconnect.mobile_event_receipts` e índices |
| Permissões | `apps/api/prisma/seed/jsons/permissions.json` | Catálogo canônico; contém as permissões mobile existentes |
| Permissões | `apps/api/src/auth/guards/permissions.guard.ts` | Bypass do administrador `id = 0` e checagem por código |
| Lojas | `apps/api/src/config/stores/stores.controller.ts` | Expõe `/api/stores/options` para selects compartilhados |
| Lojas | `apps/api/src/config/stores/stores.service.ts` | Filtra opções pela permissão e pelas lojas do usuário |
| Mobile seguro | `apps/mobile/src/core/security/secure-auth-vault.ts` | SecureStore para refresh token, verifier e binding |
| Mobile device auth | `apps/mobile/src/features/device-auth/**` | Registro, rotação, bootstrap e reação a bloqueios |
| Mobile SQLite | `apps/mobile/src/database/migrations/017-device-auth-and-offline-users.ts` | Estado local, credenciais offline e auditoria local |
| Mobile repositórios | `apps/mobile/src/database/repositories/device-auth.repository.ts` | Estado do dispositivo, último operador e auditoria local |
| Mobile sync | `apps/mobile/src/features/mobile-sync/services/mobile-sync-service.ts` | Gera/persiste `installationId` e envia outbox |
| Mobile sessão | `apps/mobile/src/features/auth/store/use-auth-store.ts` | Login, logout, troca de loja e sessão do operador |
| Mobile docs | `docs/applications/mobile/device-authentication.md` | Documenta o desenho atual de autenticação por dispositivo |
| Web rotas | `apps/web/src/routes/protectedRoutes.tsx` | Menu/rotas atuais de mobile |
| Web logs | `apps/web/src/pages/configuracoes/mobile-sync-logs/**` | Tela funcional de transmissões, não de `MobileDeviceAuditEvent` |
| Web releases | `apps/web/src/pages/configuracoes/mobile-releases/**` | Tela funcional de releases Android |
| Web compartilhado | `apps/web/src/components/**` | Layout, tabelas, filtros, permissões, tags, modais e exportação |

### 3.1 Módulos ou workers não encontrados

**Fato encontrado.**

- Não há repository dedicado às quatro tabelas; os acessos Prisma ficam concentrados em `MobileDeviceService`.
- Não há interceptor específico que sanitize `MobileDevice`, tokens ou JSON de auditoria.
- Não há worker/cron de expiração, retenção, arquivamento ou limpeza dessas quatro tabelas.
- Não há integração com push notification no mobile/API investigados.
- Não há controller de consulta administrativa das quatro tabelas.

## 4. Estrutura e finalidade de cada tabela

### 4.1 `MobileDevice`

Finalidade confirmada: representar a instalação autorizada e controlar o escopo da credencial de sincronização.

| Campo | Tipo / nulabilidade | Finalidade confirmada pelo uso | Exposição web recomendada |
| --- | --- | --- | --- |
| `id` | `UUID`, PK, obrigatório, default UUID | Identificador interno do registro e `sub` do JWT de dispositivo | Exibir abreviado; valor completo apenas em detalhe/cópia controlada |
| `installationId` | `UUID`, obrigatório, único | Identidade aleatória persistida no SQLite; é enviada nos eventos como `deviceId` | Tratar como identificador pseudônimo; abreviar/mascarar na grade |
| `name` | `String/TEXT`, obrigatório | Nome exibido da instalação; a versão mobile atual sugere o modelo no primeiro uso e permite edição local pelo usuário | Exibir com escaping como “Nome do dispositivo” |
| `platform` | `String/TEXT`, obrigatório | `android` ou `ios` validado pelos DTOs, mas não por enum/constraint no banco | Exibir como badge normalizado |
| `appVersion` | `String/TEXT`, opcional | `nativeApplicationVersion` enviado em cadastro/reemissão | Exibir, com aviso de possível desatualização |
| `deviceModel` | `String/TEXT`, opcional | Modelo técnico recebido no cadastro inicial quando a API nativa o disponibiliza | Exibir quando presente; não confundir com o nome editável |
| `status` | enum obrigatório, default `ACTIVE` | Controla autenticação: `ACTIVE`, `REVOKED`, `BLOCKED` | Exibir diretamente com rótulo e cor |
| `provisionedByUserId` | `Int`, opcional | Usuário que fez provisionamento/reprovisionamento administrativo; nulo no cadastro automático | Exibir como “provisionado por”, nunca como usuário atual |
| `registrationKeyHash` | `String/TEXT`, opcional | HMAC do binding de 256 bits da instalação automática | **Nunca retornar ao frontend** |
| `registrationSource` | `String/TEXT`, obrigatório, default `user` | Código grava `user` ou `automatic` | Exibir com rótulo normalizado; não confiar em valores arbitrários |
| `createdAt` | `DateTime/TIMESTAMP(3)`, obrigatório | Cadastro original | Exibir diretamente |
| `updatedAt` | `DateTime/TIMESTAMP(3)`, obrigatório, `@updatedAt` | Última alteração de qualquer campo | Exibir em detalhe; não confundir com última atividade |
| `lastSeenAt` | `DateTime`, opcional | Atualizado em cadastro, rotação e chamadas de sync/bootstrap | Exibir como “última atividade no servidor” |
| `lastSyncAt` | `DateTime`, opcional | Atualizado em bootstrap, outbox e pull de catálogo | Exibir como “última chamada de sincronização”, não como job completo |
| `revokedAt` | `DateTime`, opcional | Data de revogação ou bloqueio por reuso | Exibir em status/detalhe |
| `tokenVersion` | `Int`, obrigatório, default `1` | Invalida imediatamente JWTs curtos antigos | Manter fora da listagem; detalhe técnico restrito ou não retornar |
| `authorizationRevision` | `Int`, obrigatório, default `1` | Versão do escopo/autorização enviada ao mobile e à outbox | Resumir em detalhe técnico; não é dado de negócio |

Relações:

- `provisionedByUser` → `User`, opcional, com `ON DELETE SET NULL` na migration final;
- `stores` → `MobileDeviceStore[]`;
- `refreshTokens` → `MobileDeviceRefreshToken[]`;
- `auditEvents` → `MobileDeviceAuditEvent[]`.

Índices e constraints:

- PK em `id`;
- unique em `installationId`;
- índice `(status, updatedAt)`;
- índice `(registrationSource, status)`;
- o enum do status é constraint de banco;
- `platform` e `registrationSource` não têm enum/`CHECK` no banco;
- limites de tamanho existem nos DTOs, não nas colunas `TEXT`.

Regras de exclusão:

- não há endpoint de exclusão física;
- uma exclusão física por Prisma/banco apagaria em cascata lojas, refresh tokens e auditoria;
- por isso, exclusão física destruiria rastreabilidade e não deve ser a ação administrativa principal.

Sensibilidade:

- `registrationKeyHash` é derivado secreto e nunca deve sair do backend;
- `installationId` e `id` são pseudônimos persistentes e devem ser minimizados em listagens/exportações;
- `provisionedByUserId`, datas de atividade e lojas são dados pessoais/operacionais sob LGPD;
- `tokenVersion` e `authorizationRevision` são controles internos, não secrets, mas não agregam valor à grade.

Evidências: `apps/api/prisma/schema.prisma`, migrations citadas e métodos `provision`, `registerWithBinding`, `rotateToken`, `revoke`, `buildBootstrap` e `touchSync` em `apps/api/src/mobile-device/mobile-device.service.ts`.

### 4.2 `MobileDeviceStore`

Finalidade confirmada: escopo atual de lojas autorizadas para o JWT de dispositivo e para o bootstrap.

| Campo | Tipo / nulabilidade | Finalidade | Exposição web recomendada |
| --- | --- | --- | --- |
| `deviceId` | `UUID`, obrigatório | FK para o dispositivo | Não precisa ser repetido por linha na UI |
| `storeId` | `Int`, obrigatório | FK para a loja autorizada | Exibir junto ao nome da loja |
| `createdAt` | `DateTime/TIMESTAMP(3)`, obrigatório | Data em que a linha atual foi criada | Exibir com ressalva de que reprovisionamento recria as linhas |

Constraints e índices:

- PK composta `(deviceId, storeId)`, impedindo duplicidade;
- índice por `storeId`, adequado para “dispositivos por loja”;
- FK de `deviceId` com `ON DELETE CASCADE`;
- FK de `storeId` com comportamento restritivo, sem cascade.

Lacunas estruturais:

- não existe `updatedAt`, `removedAt`, `active`, origem, ator ou motivo;
- não existe sinalização de “loja atual”;
- `provision` executa `deleteMany` e `createMany`, portanto perde o histórico e recria inclusive associações inalteradas;
- no cadastro automático de um dispositivo já associado, novos `storeIds` recebidos são ignorados se já houver ao menos uma associação;
- a data não é necessariamente a primeira associação histórica.

Exposição:

- `storeId`, descrição/nome e `createdAt` podem ser apresentados;
- CNPJ não é necessário na tela de dispositivos e deve ser omitido do DTO por minimização;
- não é possível mostrar origem ou usuário da associação com os dados atuais.

Evidências: `schema.prisma` e blocos de atualização de lojas em `MobileDeviceService.provision` e `registerWithBinding`.

### 4.3 `MobileDeviceRefreshToken`

Finalidade confirmada: armazenar somente o HMAC do refresh token, sua família rotativa e o estado de rotação/revogação/reuso.

| Campo | Tipo / nulabilidade | Finalidade | Exposição web recomendada |
| --- | --- | --- | --- |
| `id` | `UUID`, PK | Identificador interno da versão do token | Omitir ou usar apenas um identificador público abreviado |
| `deviceId` | `UUID`, obrigatório | FK para dispositivo | Resolver para nome/ID mascarado |
| `tokenHash` | `String/TEXT`, obrigatório, unique | HMAC para lookup do token recebido | **Nunca retornar** |
| `familyId` | `UUID`, obrigatório | Agrupa a cadeia de rotações | Não retornar cru; agrupar server-side se necessário |
| `createdAt` | `DateTime`, obrigatório | Emissão da versão do refresh token | Exibir |
| `expiresAt` | `DateTime`, obrigatório | Expiração absoluta da versão | Exibir |
| `rotatedAt` | `DateTime`, opcional | Momento em que essa versão foi consumida e substituída | Exibir como estado/data |
| `revokedAt` | `DateTime`, opcional | Revogação administrativa, por reuso ou expiração detectada | Exibir |
| `reusedAt` | `DateTime`, opcional | Tentativa de reutilizar a versão | Exibir como incidente |
| `replacedByTokenId` | `UUID`, opcional | ID da próxima versão criada | Não retornar; não possui FK/relação Prisma |

Constraints e índices:

- PK em `id`;
- unique em `tokenHash`;
- índice `(deviceId, expiresAt)`;
- índice em `familyId`;
- FK para `MobileDevice` com `ON DELETE CASCADE`;
- `replacedByTokenId` não tem FK nem índice próprio.

Estado de sessão que pode ser derivado:

- **ativa**: não expirada e sem `rotatedAt`, `revokedAt` ou `reusedAt`;
- **expirada**: `expiresAt <= agora`;
- **rotacionada**: `rotatedAt != null`;
- **revogada**: `revokedAt != null`;
- **reutilizada/comprometida**: `reusedAt != null`.

Lacunas:

- não há usuário, IP, user agent, origem, `lastUsedAt`, motivo da revogação nem ator administrativo;
- `rotatedAt` é o último uso daquela versão, mas a versão ativa ainda não tem “último uso”;
- tokens expirados permanecem indefinidamente;
- uma visão global de sessões ativas não tem índice alinhado a todos os predicados de estado.

Evidências: `schema.prisma`, migration inicial e `rotateToken`, `revoke`, `invalidateTokenFamilyAfterReuse` em `MobileDeviceService`.

### 4.4 `MobileDeviceAuditEvent`

Finalidade confirmada: timeline técnica e de segurança vinculada ao dispositivo.

| Campo | Tipo / nulabilidade | Finalidade | Exposição web recomendada |
| --- | --- | --- | --- |
| `id` | `UUID`, PK | Identificador do evento | Exibir abreviado apenas quando necessário |
| `deviceId` | `UUID`, obrigatório | FK para o dispositivo | Resolver para o dispositivo; mascarar UUID na grade |
| `actorUserId` | `Int`, opcional | Usuário administrativo quando há um ator conhecido | Exibir nome e ID; pode ser nulo em eventos automáticos |
| `eventType` | `String/TEXT`, obrigatório | Tipo técnico do evento | Mapear para rótulo conhecido; manter código em detalhe |
| `details` | `JSONB`, opcional | Metadados variáveis | Retornar somente projeção sanitizada por tipo |
| `createdAt` | `DateTime`, obrigatório | Momento do evento | Exibir |

Constraints e índices:

- PK em `id`;
- índice `(deviceId, createdAt)`, adequado para timeline de um dispositivo;
- índice `(eventType, createdAt)`, adequado para tipo + período;
- FK para dispositivo com `ON DELETE CASCADE`;
- FK para ator com `ON DELETE SET NULL`;
- não há índice isolado em `createdAt` nem em `actorUserId`.

Tipos gravados hoje:

- `device_provisioned`;
- `device_reprovisioned`;
- `device_automatically_registered`;
- `automatic_credential_reissued`;
- `automatic_registration_rejected`;
- `device_auth_failed`;
- `refresh_token_rotated`;
- `refresh_token_reuse_detected`;
- `device_revoked`;
- `device_name_updated`;
- `bootstrap_downloaded`;
- `bootstrap_unchanged`;
- `outbox_uploaded`.

Conteúdo atual de `details`:

- `storeIds`, `platform`, `appVersion`;
- nome anterior e novo nome, limitados a 120 caracteres, somente quando há mudança real;
- `reason`, `status`;
- `familyId`;
- contagens, domínio, loja, usuários autores, resumo de ACKs;
- cursor hash do bootstrap.

**Fato encontrado.** O código atual não grava refresh token, `tokenHash`, `registrationKeyHash`, senha ou verifier em `details`. Mesmo assim, o JSON é aberto e nenhuma rotina comum de redaction impede regressões futuras.

Inconsistência:

- `DeviceSyncController.pullCatalog` chama `touchSync`;
- `touchSync` grava sempre `eventType: "outbox_uploaded"`;
- portanto, pulls de catálogo são hoje classificados como upload de outbox.

Lacunas para filtros:

- loja, resultado, origem e versão do app não são colunas;
- filtrar por loja usando o JSON é incompleto e sem índice;
- usar as lojas atuais do dispositivo para um evento histórico pode produzir resultado incorreto;
- `appVersion` aparece apenas em alguns eventos e o valor atual do dispositivo pode estar obsoleto;
- falhas de transmissão de domínio vivem em `pdtconnect.mobile_event_receipts`, não nesta tabela.

Evidências: pontos de `mobileDeviceAuditEvent.create` em `MobileDeviceService` e chamadas em `DeviceSyncController`.

### 4.5 Regras de exclusão e preservação de histórico

**Fato encontrado.** Os três filhos usam cascade quando `MobileDevice` é excluído. Isso é tecnicamente coerente para integridade referencial, mas incompatível com o objetivo administrativo de preservar rastreabilidade.

**Proposta.**

- não oferecer exclusão física na UI;
- usar status e revogação;
- definir retenção/anonimização separada para LGPD;
- se uma exclusão legal for necessária, executar processo administrativo controlado, com preservação de evento mínimo anonimizado em uma auditoria que não dependa da FK do dispositivo.

## 5. Fluxos atuais da API

### 5.1 Infraestrutura comum

O módulo `MobileDeviceModule` importa Prisma, `PgModule`, Passport, JWT e `MobileSyncModule`. O JWT de dispositivo usa `MOBILE_DEVICE_JWT_SECRET` e cai para `JWT_SECRET` se ausente. O HMAC de refresh/binding usa `MOBILE_DEVICE_AUTH_SECRET` e também cai para `JWT_SECRET`.

A API aplica globalmente:

- prefixo `/api`;
- `ValidationPipe({ whitelist: true, transform: true })`;
- `ClassSerializerInterceptor`;
- filtro de exceções Prisma.

Não existe serializer/entity de saída para os models investigados. A segurança de resposta futura deverá vir de `select` explícito e DTO de resposta, não de retornar registros Prisma completos.

Evidências: `apps/api/src/mobile-device/mobile-device.module.ts` e `apps/api/src/main.ts`.

### 5.2 Opções de provisionamento

**Início:** `GET /api/mobile/devices/provision-options`.

**Autorização:**

- `JwtAuthGuard`;
- `PermissionsGuard`;
- permissão `mobile:provisionarDispositivo`;
- administrador `id = 0` acessa todas as lojas ativas;
- demais usuários recebem somente lojas concedidas para essa permissão.

**Tabelas:** `Store`, `UserPermission`, `Permission`.

**Alterações:** nenhuma.

**Uso administrativo existente:** fornece opções de loja, mas não existe consumidor no frontend encontrado.

### 5.3 Provisionamento/reprovisionamento administrativo

**Início:** `POST /api/mobile/devices/provision`.

**Validações:**

- JWT de usuário e `mobile:provisionarDispositivo`;
- `installationId` UUID;
- nome, plataforma, versão e model limitados por DTO;
- ao menos uma loja;
- todas as lojas devem existir, estar ativas e pertencer ao escopo do administrador.

**Alterações transacionais:**

1. localiza por `installationId`;
2. cria ou atualiza `MobileDevice`;
3. define `ACTIVE`, limpa `revokedAt` e `registrationKeyHash`;
4. define origem `user` e provisionador;
5. incrementa `tokenVersion` e `authorizationRevision` no reprovisionamento;
6. apaga e recria todas as linhas de `MobileDeviceStore`;
7. revoga refresh tokens ainda não revogados;
8. cria nova família de refresh token;
9. grava `device_provisioned` ou `device_reprovisioned`.

**Resposta:** inclui refresh token cru e verifier do dispositivo.

**Conclusão.** É uma recuperação administrativa suportada pela API, mas não é adequada como ação genérica da futura tela sem um fluxo seguro de entrega ao aparelho. Retornar credenciais ao browser conflita com o requisito de não expor tokens ao frontend. O app atual não consome esse endpoint.

### 5.4 Registro automático público

**Início:** `POST /api/mobile/devices/register`.

**Guards e validações:**

- sem JWT;
- rate limit em memória por IP e `installationId`;
- flag `MOBILE_DEVICE_AUTO_REGISTRATION_ENABLED`;
- versão mínima opcional;
- DTO e UUID;
- `registrationKey` Base64 que deve decodificar para 32 bytes;
- limite configurável de dispositivos ativos.

**Alterações:**

- cria ou reutiliza `MobileDevice` por `installationId`;
- mantém o primeiro binding válido via HMAC;
- emite nova família e revoga tokens anteriores;
- incrementa `tokenVersion` ao reemitir;
- cria lojas quando é novo ou ainda não possui lojas;
- grava evento de sucesso/reemissão ou rejeição.

**Escopo de lojas atual:**

- se `storeIds` é informado, carrega essas lojas ativas;
- se vazio, carrega todas as lojas ativas com `id > 0`;
- não há enrollment code, usuário aprovador ou autorização prévia por loja;
- se um dispositivo existente já tem lojas, o payload posterior não as altera.

**Concorrência:**

- conflito unique em `installationId` (`P2002`) é recuperado com uma nova tentativa;
- a contagem de dispositivos ativos ocorre antes da transação e não serializa admissões concorrentes, podendo ultrapassar o limite em uma corrida.

### 5.5 Emissão e rotação de credenciais

**Início:** `POST /api/mobile/devices/token`, público.

**Tabelas:** `MobileDeviceRefreshToken`, `MobileDevice`, `MobileDeviceAuditEvent`.

**Fluxo:**

1. calcula HMAC do token recebido;
2. busca por `tokenHash`;
3. rejeita token inexistente;
4. trata qualquer `rotatedAt`, `revokedAt` ou `reusedAt` como reuso;
5. marca expirado como revogado e registra falha;
6. rejeita dispositivo não ativo;
7. faz claim atômico da versão via `updateMany` condicional;
8. cria próxima versão da mesma família;
9. liga `replacedByTokenId`;
10. atualiza `lastSeenAt`;
11. grava `refresh_token_rotated`;
12. retorna JWT de 15 minutos e novo refresh token.

O refresh token dura 180 dias a partir de cada rotação. O token cru só aparece em trânsito e no SecureStore do aparelho; o servidor persiste HMAC.

**Reuso/concorrência:**

- se o claim falhar, toda a família é revogada;
- o dispositivo vira `BLOCKED`;
- `tokenVersion` e `authorizationRevision` são incrementados;
- é gravado `refresh_token_reuse_detected`.

**Risco.** O mobile serializa a rotação com uma Promise em memória, mas isso não coordena necessariamente processos/runtimes diferentes. Uma corrida legítima ou uma repetição após resposta perdida pode ser tratada como comprometimento.

### 5.6 Autenticação do JWT de dispositivo

`DeviceJwtStrategy` exige:

- `typ = "device"`;
- todos os scopes `mobile:sync`, `mobile:bootstrap`, `mobile:upload`;
- dispositivo existente e `ACTIVE`;
- `tokenVersion` igual;
- `installationId` igual.

A strategy busca as lojas atuais no banco em toda autenticação. Assim, remoções de loja podem valer sem aguardar a expiração do JWT. O `authorizationRevision` não está no payload do JWT; o principal recebe a revisão atual carregada do banco.

### 5.7 Bootstrap

**Início:** `GET /api/mobile/sync/bootstrap`, com JWT de dispositivo.

**Leituras:**

- `MobileDevice` e `MobileDeviceStore`;
- `Store`;
- usuários ativos, habilitados para mobile e com permissão nas lojas;
- permissões;
- login VRMaster pela conexão `PgService`.

**Resposta:**

- lojas autorizadas;
- usuários e permissões;
- credencial offline derivada por dispositivo;
- cursor hash, revisão de autorização e metadados.

**Alterações:**

- atualiza `lastSeenAt` e `lastSyncAt`;
- grava `bootstrap_downloaded` ou `bootstrap_unchanged`.

**Segurança.** O bcrypt original não é retornado. Ainda assim, o dispositivo recebe material de login offline derivado e uma chave verificadora própria. Isso reforça a necessidade de enrollment confiável e escopo de lojas mínimo.

### 5.8 Upload da outbox

**Início:** `POST /api/mobile/sync/outbox`, com JWT de dispositivo.

**Validações:**

- todo evento deve ter `actorUserId`;
- `event.deviceId`, quando presente, deve ser igual ao `installationId` do principal;
- loja deve pertencer ao dispositivo;
- ator deve estar ativo, habilitado para mobile e continuar autorizado;
- há mapeamento específico de permissão para alguns tipos de evento.

**Inconsistência de nomenclatura.**

- `MobileDevice.id` é o UUID primário do servidor;
- a outbox chama de `deviceId` o UUID local `installationId`;
- `pdtconnect.mobile_event_receipts.device_id` recebe esse `installationId`;
- a correlação com `MobileDevice` deve ocorrer por `installationId`, não por `id`.

**Alterações:**

- processa/idempotentiza os eventos em `pdtconnect.mobile_event_receipts`;
- atualiza `lastSeenAt` e `lastSyncAt`;
- grava um `MobileDeviceAuditEvent` `outbox_uploaded` com resumo.

Falhas por evento ficam no recibo operacional. Falhas de transporte sem chegada ao servidor ficam apenas no SQLite/estado local e não aparecem em `MobileDeviceAuditEvent`.

### 5.9 Pull de catálogos

**Início:** `POST /api/mobile/sync/catalog/pull`.

- valida loja no escopo do dispositivo;
- chama o serviço de catálogo com um principal sintético `id = 0`;
- atualiza datas do dispositivo;
- grava incorretamente `outbox_uploaded`, embora seja pull.

### 5.10 Revogação administrativa

**Início:** `POST /api/mobile/devices/:id/revoke`.

**Autorização:**

- JWT web;
- `mobile:provisionarDispositivo`;
- o administrador não global deve ter a permissão para **todas** as lojas do dispositivo;
- administrador `id = 0` ignora a restrição.

**Alterações transacionais:**

- `status = REVOKED`;
- `revokedAt = agora`;
- incrementa `tokenVersion` e `authorizationRevision`;
- revoga todos os refresh tokens ainda não revogados;
- grava `device_revoked` com ator e lojas.

**Lacunas:**

- não recebe motivo;
- repetir a ação incrementa revisões e gera novo evento, portanto não é idempotente;
- não há endpoint de reativação;
- não há endpoint específico de bloqueio;
- não há revogação de sessões sem revogar o dispositivo.

**Interação problemática.** Se o cliente tentar usar depois um token marcado como revogado, `rotateToken` entra primeiro na regra de reuso e pode mudar o dispositivo de `REVOKED` para `BLOCKED`.

### 5.11 Endpoints legados/adjacentes de sync

Também existem:

- `POST /api/mobile-sync/events/push`;
- `POST /api/mobile-sync/catalog/pull`.

Eles usam JWT de usuário web/mobile, enquanto o app atual usa `/api/mobile/sync/*` com credencial de dispositivo. Os dois fluxos alimentam os recibos operacionais. A futura área deve reconhecer essa coexistência para não atribuir `deviceId = null` ou eventos legados a falha de cadastro.

### 5.12 Limpeza, expiração e push

**Fato encontrado.**

- não há job de limpeza de `MobileDeviceRefreshToken`;
- não há retenção de `MobileDeviceAuditEvent`;
- não há arquivamento;
- não há push token, integração Expo Notifications/FCM/APNs ou limpeza de push inválido;
- existe `PATCH /api/mobile/devices/me` para o próprio dispositivo atualizar somente o nome; não há heartbeat geral de metadados.

## 6. Fluxos atuais do aplicativo mobile

### 6.1 Identificação da instalação

`ensureSyncDeviceId`:

1. lê `app_meta['sync.device_id']` no SQLite;
2. reutiliza o valor se existir;
3. caso contrário gera `Crypto.randomUUID()`;
4. persiste no SQLite.

Esse ID:

- não vem de IMEI, Android ID, IDFV ou hardware;
- identifica a instalação enquanto o SQLite for preservado;
- pode mudar após reinstalação/limpeza completa;
- é usado como `installationId` no registro;
- é usado como `deviceId` nos envelopes de outbox.

Evidência: `apps/mobile/src/features/mobile-sync/services/mobile-sync-service.ts`.

### 6.2 Binding e armazenamento seguro

O app gera 32 bytes aleatórios para `deviceRegistrationKey` e guarda no `expo-secure-store`. Também guarda:

- refresh token do dispositivo;
- verifier key;
- token de usuário online.

No Android/iOS é usado `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`. No target web do Expo há fallback apenas em memória.

O SQLite armazena IDs, status, revisão, cursor, última sincronização e último operador, mas não o refresh token/verifier.

Evidências: `secure-auth-vault.ts`, `device-auth.repository.ts` e migration 017.

### 6.3 Registro na API

Na primeira sincronização sem credencial:

- usa `installationId`;
- usa o nome persistido localmente; na ausência dele, tenta o modelo, o nome nativo e por fim o fallback da aplicação;
- envia `android`/`ios`;
- envia `Application.nativeApplicationVersion`;
- envia `deviceModel` quando `Platform.constants.Model` ou a API compatível do iOS o disponibiliza;
- envia o binding;
- envia a loja do job quando conhecida, ou lista vazia.

Após sucesso, salva os secrets no SecureStore e o estado no SQLite.

### 6.3.1 Nome editável da instalação

`MobileDevice.name` passa a representar o nome exibido do aparelho. O mobile persiste a preferência de identificação em `app_meta`, sem tabela ou migration adicional. A precedência é: nome personalizado local, nome válido retornado pelo bootstrap, modelo do aparelho e fallback da aplicação.

O modelo é apenas sugestão inicial e continua separado em `deviceModel`, que representa o dado técnico. A tela de configurações permite editar o nome e preencher o campo novamente com o modelo; salvar sempre ocorre primeiro no SQLite. Quando há credencial válida, o app tenta `PATCH /api/mobile/devices/me`; falhas ficam pendentes e são tentadas novamente de forma best-effort após um bootstrap futuro, sem falhar o job principal. O bootstrap ganhou apenas o bloco opcional `device` com `name`/`deviceModel`, fora do hash do cursor, para compatibilidade com instalações existentes.

O endpoint usa `DeviceAuthGuard`, deriva o registro do principal autenticado, aceita somente `name`, não retorna o model Prisma e grava `device_name_updated` somente quando há mudança real. Nenhuma regra de cadastro, rotação de refresh token, `tokenVersion`, `authorizationRevision`, lojas, login offline, logout, conteúdo transacional do bootstrap ou outbox foi alterada por essa funcionalidade.

### 6.4 Lojas autorizadas e loja atual

Há dois conceitos distintos:

1. **Lojas autorizadas do dispositivo**: vêm de `MobileDeviceStore` no bootstrap.
2. **Loja atual do usuário**: preferência SQLite `current_store_id`, por usuário.

A troca de loja:

- valida contra `availableStores` locais;
- persiste em preferências do usuário;
- limpa o resultado de scan;
- não chama endpoint de dispositivo;
- não altera `MobileDeviceStore`;
- não envia evento de auditoria.

Em uma sincronização sem sessão, o app tenta a loja do último operador ou a primeira loja ativa local.

### 6.5 Refresh tokens

- o refresh token fica no SecureStore;
- o access token do dispositivo fica somente em memória;
- a Promise `refreshPromise` evita rotação concorrente no mesmo runtime JS;
- o access token é reutilizado enquanto restar mais de 60 segundos;
- em `401`, a chamada protegida tenta renovar e repetir uma vez;
- token expirado/inválido pode acionar novo registro da mesma instalação;
- bloqueio/revogação/mismatch muda o estado SQLite para `REVOKED` e exibe mensagem administrativa.

### 6.6 Login, logout e troca de usuário

Sessão do operador e credencial do dispositivo são independentes:

- login online/offline atualiza `last_operator_user_id` apenas no SQLite;
- logout apaga sessão e token do usuário;
- logout **não** apaga ou revoga a credencial do dispositivo;
- o aparelho pode continuar sincronizando sem usuário logado;
- troca de usuário ocorre por logout/login e não cria relação server-side em `MobileDevice`.

Há helpers `unlinkDeviceLocally` e `revokeAndUnlinkCurrentDevice`, mas não foi encontrado uso em tela/rota mobile. O segundo depende de JWT de usuário e da permissão administrativa do endpoint.

### 6.7 Auditoria local enviada ou não

O mobile grava em `auth_audit_events`:

- `online_login_succeeded`;
- `offline_login_succeeded`;
- `offline_login_failed`;
- `user_logged_out`;
- `device_automatically_registered`;
- eventos de reautorização/bloqueio;
- `current_user_access_revoked`.

**Fato encontrado.** Não existe código que leia os eventos pendentes dessa tabela e os envie. O campo `synced_at` e o índice de pendentes existem, mas não há fluxo de transmissão. Logo:

- login/logout/troca de usuário não aparecem no servidor;
- falha offline não aparece no servidor;
- `MobileDeviceAuditEvent` não representa a auditoria local do operador.

Eventos operacionais de ruptura/troca/consumo/produção/balanço são enviados pela outbox e viram recibos em `pdtconnect.mobile_event_receipts`.

### 6.8 Reação a revogação

- o JWT curto é invalidado imediatamente porque a strategy consulta status e `tokenVersion`;
- a tentativa protegida recebe `401`, limpa o access token em memória e tenta renovar;
- o endpoint de refresh devolve código de bloqueio/revogação;
- o app marca o estado local como `REVOKED`;
- a sincronização passa a falhar como erro de autenticação sem retry automático indefinido;
- o app tenta revalidar a mesma instalação em sincronizações futuras, mas o servidor recusa até intervenção administrativa.

### 6.9 Metadados disponíveis

| Informação | Mobile envia? | API armazena? | Observação |
| --- | --- | --- | --- |
| `installationId` | Sim | Sim | UUID da instalação, não hardware |
| Nome | Sim | Sim | Editável e persistido localmente; modelo é apenas sugestão inicial |
| Plataforma | Sim | Sim | Android/iOS |
| Versão do app | Sim | Sim | Somente em registro/reemissão |
| Build number | Não | Não em `MobileDevice` | Existe em `MobileAppRelease`, não no aparelho |
| Modelo | Sim, quando disponível | Sim | Metadado técnico enviado no cadastro inicial |
| Fabricante | Não | Não | Exigiria coleta/model |
| Versão do SO | Não | Não | Exigiria coleta/model |
| Push token | Não | Não | Sem integração |
| Último acesso | Indireto | `lastSeenAt` | Atividade de API |
| Última sincronização | Indireto | `lastSyncAt` | Chamada, não conclusão global |
| Loja atual | Local | Não | Preferência por usuário |
| Lojas autorizadas | Recebe no bootstrap | Sim | `MobileDeviceStore` |
| Último operador | Local | Não | `last_operator_user_id` no SQLite |

### 6.10 Inconsistências entre mobile e API

1. `appVersion` pode ficar obsoleto após atualização do app, pois uma credencial ativa evita novo registro.
2. `deviceId` nos eventos/recibos significa `installationId`, não `MobileDevice.id`.
3. `auth_audit_events.synced_at` sugere transmissão futura, mas nenhum transmissor existe.
4. `BLOCKED` existe no servidor, mas o estado local só diferencia `REVOKED`/reauth; ambos chegam como bloqueio administrativo.
5. Pull de catálogo é auditado no servidor como `outbox_uploaded`.
6. `lastSyncAt` no servidor não representa o status persistido do job completo que existe no SQLite.
7. Loja atual e último operador são conceitos locais, embora sejam candidatos naturais à interface administrativa.

## 7. Implementações web já existentes

### 7.1 Administração das quatro tabelas

**Fato encontrado.** Não existem em `apps/web/src`:

- rota de dispositivos;
- página de dispositivo;
- página de sessões;
- página para `MobileDeviceAuditEvent`;
- service/hook/tipo TypeScript para as quatro tabelas;
- item de menu de “Dispositivos”;
- cliente do endpoint de provisionamento/revogação.

Não foi encontrado código aparentemente abandonado com nomes `mobile-device-admin`, `mobile-device`, `devices` ou `sessions`.

### 7.2 Logs de Transmissão Mobile

Implementação funcional em `apps/web/src/pages/configuracoes/mobile-sync-logs/**`:

- rota `/configuracoes/mobile/logs`;
- permissão `mobile-sync-logs:consultar`;
- filtros de período, usuário, rotina e loja;
- paginação server-side, máximo de 100 itens por chamada;
- `SimpleTable`, tags de status, modal de detalhes;
- exportação Excel/PDF dos registros carregados;
- detalhe que mostra `requestPayload` e `responsePayload` completos.

Backend:

- `GET /api/mobile-sync/logs`;
- `GET /api/mobile-sync/logs/users`;
- restrição por loja no service;
- consulta a `pdtconnect.mobile_event_receipts`;
- enriquecimento de usuários via Prisma.

O que pode ser reutilizado:

- layout de filtros;
- paginação;
- badges de status;
- modal/página de detalhe;
- tratamento de loading/erro/vazio;
- regra de escopo de lojas no backend.

O que não deve ser duplicado:

- falhas de eventos operacionais;
- payload de ruptura/troca/consumo/produção/balanço;
- status dos recibos.

Riscos atuais a considerar:

- o filtro não aceita dispositivo, embora a resposta contenha `deviceId`;
- o `deviceId` é `installationId`;
- payloads JSON completos chegam ao browser;
- exportação cobre apenas a página carregada, não necessariamente todos os resultados.

### 7.3 Versões Mobile

Implementação funcional em `apps/web/src/pages/configuracoes/mobile-releases/**` e `apps/api/src/mobile-updates/**`:

- lista e publica APK Android;
- marca latest/required;
- guarda `versionName` e `buildNumber`;
- possui permissões separadas de consulta/publicação/download.

Pode apoiar um indicador de versão instalada, mas:

- `MobileDevice` só guarda `appVersion`, não build;
- o valor pode estar desatualizado;
- `MobileAppPlatform` atualmente só contém Android;
- comparar apenas strings de versão pode ser ambíguo.

### 7.4 Risco de duplicação

Uma nova “Auditoria de Dispositivos” não deve substituir “Logs de Transmissão Mobile”.

Proposta de fronteira:

- **Auditoria do dispositivo**: cadastro, credenciais, status, bootstrap, revogações e ações administrativas.
- **Transmissões**: eventos de negócio e seus ACKs/erros.
- A página de detalhe pode ter um link “Ver transmissões deste dispositivo”, após adicionar filtro por `installationId` ao endpoint existente.

## 8. Dados disponíveis para uma interface administrativa

| Dado desejado | Fonte atual | Confiabilidade/semântica | Situação |
| --- | --- | --- | --- |
| Identificador interno | `MobileDevice.id` | Confiável | Disponível |
| Identificador da instalação | `installationId` | Confiável enquanto instalação persiste | Disponível, mascarar |
| Nome | `name` | Nome editável no mobile, com fallback compatível | Disponível |
| Plataforma | `platform` | Validada no DTO | Disponível |
| Versão do app | `appVersion` | Pode ficar obsoleta | Parcial |
| Modelo | `deviceModel` | Enviado no cadastro quando disponível | Disponível quando coletado |
| Status | `status` | Autoritativo | Disponível |
| Origem do cadastro | `registrationSource` | `user`/`automatic` no código | Disponível |
| Provisionador | `provisionedByUser` | Não é usuário atual | Disponível com rótulo correto |
| Cadastro | `createdAt` | Autoritativo | Disponível |
| Última atividade | `lastSeenAt` | Token/registro/sync | Disponível com rótulo correto |
| Última chamada de sync | `lastSyncAt` | Não é conclusão do job | Disponível com rótulo correto |
| Revogação | `revokedAt` | Pode também refletir bloqueio por reuso | Disponível |
| Lojas autorizadas | `MobileDeviceStore` | Estado atual | Disponível |
| Data da associação atual | `MobileDeviceStore.createdAt` | Recriada em provisionamento | Parcial |
| Sessões/credenciais | `MobileDeviceRefreshToken` | Estado derivável | Disponível via endpoint seguro |
| Timeline técnica | `MobileDeviceAuditEvent` | Server-side | Disponível via endpoint sanitizado |
| Transmissões | `mobile_event_receipts` | Outra fonte/conexão | Disponível em tela adjacente |
| Última release Android | `MobileAppRelease` | Autoritativa para publicação | Disponível |

## 9. Dados ausentes ou insuficientes

### 9.1 Exigem coleta/modelo/processo

- fabricante;
- versão do sistema operacional;
- build instalado;
- push token, validade e atualização;
- usuário atual;
- loja atual;
- histórico completo de usuários;
- histórico de lojas autorizadas;
- motivo/ator de revogação de refresh token;
- IP/user agent/contexto;
- bloqueio temporário (`blockedUntil`);
- motivo de bloqueio/revogação no próprio dispositivo;
- conclusão e resultado do job global de sync no servidor;
- resultado/origem/loja/appVersion estruturados por evento de auditoria.

### 9.2 Podem ser inferidos, mas não devem ser apresentados como fatos

- “usuário vinculado” a partir de `provisionedByUser`;
- “usuário atual” a partir do último recibo;
- “loja atual” a partir do último evento enviado;
- “última sincronização completa” a partir de `lastSyncAt`;
- “versão desatualizada” apenas por comparação textual com latest;
- “sessão do usuário” a partir de refresh token do dispositivo.

### 9.3 Ausência de histórico

As atualizações atuais sobrescrevem ou apagam:

- lojas antigas do dispositivo;
- binding anterior no reprovisionamento;
- semântica anterior de `revokedAt` ao reativar;
- relação entre token revogado e motivo/ator.

O `MobileDeviceAuditEvent` preserva parte das ações, mas não permite reconstruir todos os estados porque os detalhes não são uniformes.

## 10. Riscos de segurança

### 10.1 Enrollment público e escopo de lojas — risco alto

`POST /mobile/devices/register` não exige autenticação e aceita lojas ativas. Payload vazio resulta em todas as lojas ativas. Depois, o bootstrap entrega usuários, lojas, permissões e material derivado para login offline.

Isso pode ser intencional para instalação sem login, mas a confiança está baseada apenas em:

- posse de um binding recém-gerado pelo próprio cliente;
- limite de tentativas;
- limite total de dispositivos;
- versão mínima.

Não há aprovação prévia, código de pareamento, allowlist, MDM ou vínculo a um usuário autorizado.

**Proposta prioritária:** validar com produto/segurança se o cadastro automático aberto é aceitável. Caso não seja, a área administrativa deve fazer parte de um fluxo de enrollment pendente/aprovado, e não apenas listar dispositivos já ativos.

### 10.2 Segredos e hashes

Nunca retornar:

- `deviceRefreshToken`;
- `tokenHash`;
- `registrationKeyHash`;
- `deviceVerifierKey`;
- `familyId` cru;
- `replacedByTokenId`;
- senha/hash bcrypt;
- verifier/salt de credencial offline;
- secrets de configuração.

O endpoint atual de `provision` retorna credenciais cruas e não deve ser chamado por uma tela administrativa comum.

### 10.3 Push tokens

Não existem hoje. Se adicionados:

- nunca mostrar o token completo;
- exibir apenas estado, plataforma, data e sufixo curto;
- criptografar ou proteger no armazenamento;
- remover/inativar após respostas definitivas do provedor;
- registrar atualização sem colocar o valor no JSON de auditoria.

### 10.4 Identificadores e LGPD

- `installationId`, dispositivo, lojas, usuários, IP e atividade formam dados pessoais/pseudônimos;
- mostrar somente prefixo/sufixo na grade;
- evitar exportar UUID completo;
- limitar quem pode ver histórico de usuários;
- definir base legal, prazo de retenção e processo de anonimização.

### 10.5 Autorização por loja e IDOR

O `PermissionsGuard` verifica somente a presença do código. A restrição por loja precisa ocorrer no service, como já ocorre em `revoke` e `MobileSyncLogsService`.

Para todo endpoint por `:id`:

1. carregar o dispositivo e suas lojas;
2. resolver lojas permitidas do usuário;
3. autorizar antes de retornar ou alterar;
4. não executar `update({ where: { id } })` sem essa verificação;
5. decidir como tratar dispositivo multi-loja.

Para mutações, a recomendação é exigir acesso a **todas** as lojas vinculadas, como o `revoke` atual. Dispositivos sem loja devem exigir grant global ou administrador `id = 0`.

### 10.6 Ações destrutivas

- usar `ConfirmModal`, nunca `window.confirm`;
- exigir motivo administrativo com tamanho limitado;
- mostrar impacto: dispositivo, lojas e número de sessões;
- desabilitar duplo envio;
- retornar o novo estado;
- registrar ator, motivo, estado anterior/novo e lojas na mesma transação;
- tornar repetição idempotente.

### 10.7 Concorrência entre revogação e renovação

O claim atômico de rotação é bom, mas a regra de reuso é agressiva:

- dois refreshes concorrentes podem bloquear o dispositivo;
- resposta perdida seguida de retry pode parecer reuso;
- token revogado administrativamente usado depois pode mudar `REVOKED` para `BLOCKED`.

Antes de expor reativação/bloqueio:

- definir semântica distinta para token rotacionado, revogado e reutilizado;
- preservar o motivo original da revogação;
- avaliar janela curta de tolerância ou idempotency key de rotação;
- garantir que contextos nativos/JS não rotacionem em paralelo;
- testar corrida entre `revoke`, `reactivate` e `token`.

### 10.8 JSON de auditoria

Riscos:

- inclusão acidental de token/senha/documento;
- payload grande;
- falta de schema;
- impossibilidade de indexar filtros de negócio de forma estável;
- exposição direta como já ocorre no modal de logs de transmissão.

**Proposta:**

- catálogo de tipos;
- DTO de detalhe por evento;
- allowlist de chaves;
- redactor recursivo defensivo para nomes como `token`, `secret`, `password`, `authorization`, `hash`, `verifier`, `document`;
- limite de tamanho;
- testes que garantam ausência de campos proibidos;
- nunca retornar `details` Prisma cru.

### 10.9 Auditoria administrativa

As ações atuais de provisionar/revogar já gravam em `MobileDeviceAuditEvent` com ator. Para o futuro:

- gravar também reativação, bloqueio, alteração de lojas e encerramento de sessões;
- usar transação única com a ação;
- guardar motivo obrigatório e estado anterior/novo;
- não guardar credenciais;
- manter essa tabela como timeline do alvo.

Não existe auditoria administrativa genérica no projeto. Criar outra tabela só é recomendado se houver necessidade transversal/compliance. Se criada, pode haver dois registros coordenados: timeline do dispositivo e log administrativo imutável. Sem essa necessidade, uma estrutura explícita e bem retida em `MobileDeviceAuditEvent` evita complexidade.

### 10.10 Dispositivo comprometido

- `BLOCKED` por reuso deve permanecer distinto de revogação manual;
- reativação de `BLOCKED` deve exigir permissão mais restrita e motivo;
- preservar o binding pode ser seguro quando só o refresh vazou; limpar binding exige novo pareamento confiável;
- a UI deve destacar incidente de reuso e não oferecer reativação “rápida” sem contexto.

### 10.11 Rate limit e secrets de fallback

- o rate limit de registro é local à instância; múltiplas réplicas multiplicam o limite;
- `/token` não tem rate limit específico;
- os secrets dedicados caem para `JWT_SECRET` se ausentes, reduzindo separação criptográfica;
- produção deve exigir secrets distintos e um limitador distribuído/gateway.

## 11. Riscos de performance

### 11.1 Crescimento

`MobileDevice` e `MobileDeviceStore` devem permanecer pequenos para dezenas de aparelhos. As tabelas de alto crescimento são:

- `MobileDeviceRefreshToken`: uma linha por rotação;
- `MobileDeviceAuditEvent`: uma linha por rotação, bootstrap e chamada de sync, além de incidentes;
- `pdtconnect.mobile_event_receipts`: uma linha por evento operacional.

Com access token de 15 minutos, a rotação pode gerar muitos registros durante uso contínuo. Não há retenção.

### 11.2 Adequação dos índices atuais

| Consulta | Índice atual | Avaliação |
| --- | --- | --- |
| Timeline por dispositivo | `(deviceId, createdAt)` | Adequado |
| Evento por tipo/período | `(eventType, createdAt)` | Adequado |
| Auditoria global apenas por período | Nenhum por `createdAt` isolado | Insuficiente em alto volume |
| Auditoria por ator | Nenhum | Insuficiente |
| Auditoria por loja/origem/resultado | Campos inexistentes | Exige modelo/índice |
| Tokens de um dispositivo por expiração | `(deviceId, expiresAt)` | Adequado |
| Família de token | `familyId` | Adequado |
| Sessões globais ativas | Nenhum índice de estado | Pode degradar |
| Dispositivos por loja | `MobileDeviceStore(storeId)` | Adequado |
| Dispositivos por status | `(status, updatedAt)` | Parcial |
| Inativos por `lastSeenAt` | Nenhum | Pode exigir índice |
| Por plataforma/versão | Nenhum | Aceitável em dezenas; revisar com crescimento |

### 11.3 Paginação

- auditoria e sessões devem ter paginação obrigatória;
- nunca oferecer “Tudo” para auditoria, mesmo que `PaginationBar` suporte `pageSize = 0`;
- máximo recomendado: 100 itens por chamada;
- para auditoria crescente, preferir cursor estável `(createdAt, id)` em vez de offsets profundos;
- dispositivos podem usar `page/pageSize` por serem poucos.

### 11.4 Joins e N+1

Evitar:

- carregar stores, token count e último evento em consultas separadas por dispositivo;
- uma query Prisma por ator da auditoria;
- correlacionar recibos operacionais por chamada individual.

Usar:

- `select/include` controlados;
- `_count` ou agregações por lote;
- joins/batches para lojas e atores;
- correlação por `installationId` em lote quando consultar o banco de recibos.

A correlação com `pdtconnect.mobile_event_receipts` é application-side porque `PrismaService` e `PgService` usam conexões/configurações distintas. Não pressupor join SQL entre elas.

### 11.5 Dashboards

Para dezenas de dispositivos:

- contagens em `MobileDevice` e `MobileDeviceStore` podem ser on-demand;
- sessões ativas podem ser agregadas on-demand após índice adequado;
- erros por período devem ter período obrigatório;
- recorrência em recibos/auditoria pode ser calculada em janela curta.

Cache não é necessário no MVP. Considerar cache/materialização somente quando:

- agregações passarem a varrer grande volume;
- dashboards forem atualizados em alta frequência;
- houver múltiplos usuários simultâneos.

### 11.6 Retenção e arquivamento

Definir antes de produção:

- auditoria online pesquisável, por exemplo uma janela operacional validada por LGPD;
- tokens expirados/revogados preservados pelo tempo necessário à investigação e depois removidos/anônimos;
- recibos operacionais com política separada;
- job incremental, paginado e observável;
- arquivamento antes de exclusão, se exigido;
- índices/particionamento por data somente quando o volume justificar.

### 11.7 Exportações

- não exportar raw JSON;
- não exportar IDs completos por padrão;
- PDF de auditoria não é recomendado;
- Excel de dispositivos pode ser permitido com colunas sanitizadas;
- Excel de auditoria deve ter período curto, limite de linhas e geração server-side/assíncrona se exceder o limite;
- deixar explícito se a exportação contém “página atual” ou “todos os resultados”.

## 12. Funcionalidades possíveis

Legenda de classificação solicitada:

- **já suportada**;
- **suportada parcialmente**;
- **exige novo endpoint**;
- **exige mudança de modelo**;
- **não recomendada**;
- **não aplicável ao funcionamento atual**.

### 12.1 Cadastro e consulta de dispositivos

| Funcionalidade/dado | Classificação | Justificativa |
| --- | --- | --- |
| Identificador do dispositivo | Exige novo endpoint | Dados existem; não há consulta administrativa |
| Nome amigável | Suportada parcialmente | `name` existe, mas recebe nome do app; nome administrativo separado exigiria model |
| Fabricante | Exige mudança de modelo | Não coletado |
| Modelo | Suportada parcialmente | Campo/DTO existem; mobile não envia |
| Sistema operacional | Suportada parcialmente | `platform` existe; não há nome/versão detalhada |
| Versão do sistema | Exige mudança de modelo | Não coletada |
| Versão do aplicativo | Exige novo endpoint | Campo existe, mas pode ficar obsoleto |
| Build instalado | Exige mudança de modelo | Release tem build, dispositivo não |
| Usuário vinculado/atual | Não aplicável ao funcionamento atual | Credencial é do dispositivo; usuário atual fica local |
| Provisionador | Exige novo endpoint | Relação existe e tem semântica clara |
| Loja atual | Exige mudança de modelo | Fica no SQLite por usuário |
| Lojas autorizadas | Exige novo endpoint | `MobileDeviceStore` suporta |
| Data de registro | Exige novo endpoint | `createdAt` suporta |
| Último acesso | Suportada parcialmente | `lastSeenAt` é atividade de API |
| Última sincronização | Suportada parcialmente | `lastSyncAt` não prova job completo |
| Status | Exige novo endpoint | Enum suporta |
| Status push | Não aplicável ao funcionamento atual | Não há push |
| Atualização do push token | Não aplicável ao funcionamento atual | Não há push |

### 12.2 Administração

| Ação | Classificação | Observação |
| --- | --- | --- |
| Revogar dispositivo | Já suportada | Endpoint existente; precisa motivo/idempotência antes da UI |
| Reativar dispositivo | Suportada parcialmente | `provision` reativa, mas retorna secrets e não serve como ação comum |
| Bloquear indefinidamente | Exige novo endpoint | Status existe; sem endpoint |
| Bloquear temporariamente | Exige mudança de modelo | Falta `blockedUntil`/motivo |
| Encerrar todas as sessões | Exige novo endpoint | Tokens e `tokenVersion` suportam |
| Revogar todos os refresh tokens | Exige novo endpoint | `revoke` faz junto com revogação do device; ação isolada não existe |
| Remover push inválido | Não aplicável ao funcionamento atual | Sem push |
| Desvincular usuário atual | Não aplicável ao funcionamento atual | Não há vínculo server-side |
| Limpar `provisionedByUserId` | Não recomendada | Apagaria semântica histórica |
| Atualizar lojas autorizadas | Exige novo endpoint | Join table suporta, histórico não |
| Ver sessões ativas | Exige novo endpoint | Estado derivável sem expor hash |
| Histórico de usuários | Exige mudança de modelo | Local auth não é transmitida; recibos dão apenas visão parcial |

### 12.3 Sessões

| Campo/visão | Classificação | Observação |
| --- | --- | --- |
| Dispositivo | Exige novo endpoint | Relação existe |
| Usuário | Não aplicável ao funcionamento atual | Token é do dispositivo |
| Criação/expiração | Exige novo endpoint | Campos existem |
| Revogação/rotação/reuso | Exige novo endpoint | Campos existem |
| Motivo da revogação | Exige mudança de modelo | Ausente |
| Último uso | Suportada parcialmente | `rotatedAt` só para versão consumida |
| IP/user agent | Exige mudança de modelo | Ausentes |
| Status derivado | Exige novo endpoint | Calculável |
| Exibir token/hash/família crua | Não recomendada | Informação sensível/interna |

### 12.4 Lojas

| Funcionalidade | Classificação | Observação |
| --- | --- | --- |
| Lojas associadas | Exige novo endpoint | Suportado por `MobileDeviceStore` |
| Data da associação atual | Exige novo endpoint | Existe, mas é recriada |
| Origem/ator da associação | Exige mudança de modelo | Ausentes |
| Dispositivos por loja | Exige novo endpoint | Índice existente |
| Sem loja | Exige novo endpoint | Consultável |
| Loja inativa vinculada | Exige novo endpoint | Consultável via join |
| Loja atual | Exige mudança de modelo | Local |
| Loja fora do acesso do usuário atual | Não aplicável ao funcionamento atual | Usuário atual não está no servidor |
| Loja fora do acesso do provisionador | Suportada parcialmente | Comparável, mas provisionador não é operador atual |

### 12.5 Auditoria

| Funcionalidade/filtro | Classificação | Observação |
| --- | --- | --- |
| Período | Suportada parcialmente | Endpoint/índice global ainda necessários |
| Dispositivo | Exige novo endpoint | Índice já existe |
| Usuário ator | Suportada parcialmente | Coluna existe; falta índice/endpoint |
| Loja | Exige mudança de modelo | JSON/current stores não preservam histórico |
| Tipo de evento | Exige novo endpoint | Coluna e índice existem |
| Resultado | Exige mudança de modelo | Não estruturado |
| Origem | Exige mudança de modelo | Não estruturada |
| Versão do app | Exige mudança de modelo | Incompleta e potencialmente obsoleta |
| Timeline do dispositivo | Exige novo endpoint | Bem suportada pelo índice atual |
| Falhas recorrentes de auth | Suportada parcialmente | Alguns tipos existem |
| Tentativas com device revogado | Suportada parcialmente | Registro/reautorização registram; sem contexto uniforme |
| Troca de usuário | Exige mudança de processo/modelo | Evento local não transmitido |
| Troca de loja | Exige mudança de processo/modelo | Não auditada |
| Renovação de token | Exige novo endpoint | Evento existe |
| Logout | Exige mudança de processo/modelo | Local apenas |
| Registro de push | Não aplicável ao funcionamento atual | Sem push |
| Falha de autenticação | Suportada parcialmente | Expiração/status/reuso; token desconhecido não tem device |
| Falha de sincronização | Suportada parcialmente | Recibos operacionais em outra fonte; transporte local pode não chegar |

### 12.6 Indicadores

| Indicador | Classificação | Fonte/limitação |
| --- | --- | --- |
| Total registrados | Exige novo endpoint | `MobileDevice.count` |
| Ativos/revogados/bloqueados | Exige novo endpoint | `status` |
| Sem acesso recente | Exige novo endpoint | Janela sobre `lastSeenAt` |
| Por loja | Exige novo endpoint | `MobileDeviceStore` |
| Por versão | Exige novo endpoint | `appVersion`, possivelmente obsoleta |
| Versão desatualizada | Suportada parcialmente | Comparação com release; build ausente |
| Por sistema operacional | Exige novo endpoint | Apenas plataforma |
| Sessões ativas | Exige novo endpoint | Estado derivado |
| Tokens expirados | Exige novo endpoint | `expiresAt` |
| Erros no período | Suportada parcialmente | Exige taxonomia/junção com recibos |
| Falhas recorrentes | Suportada parcialmente | Duas fontes e eventos locais ausentes |
| Sem push válido | Não aplicável ao funcionamento atual | Sem push |
| Sem loja válida | Exige novo endpoint | Sem loja ou apenas loja inativa |

## 13. Funcionalidades não recomendadas

1. Exclusão física de dispositivo pela UI.
2. Retornar models Prisma completos.
3. Expor token, hash, binding, verifier, família ou lineage de token.
4. Expor `details`/payloads JSON sem sanitização.
5. Chamar `provision` pelo browser e entregar o refresh token ao frontend.
6. Chamar `provisionedByUser` de “usuário atual”.
7. Chamar `lastSyncAt` de “última sincronização concluída”.
8. Chamar `MobileDeviceStore` de “loja atual”.
9. Tratar `pdtconnect.mobile_event_receipts.device_id` como `MobileDevice.id`.
10. Bloqueio temporário sem `blockedUntil`, motivo e regra de expiração.
11. Desvincular provisionador para simular troca de usuário.
12. Reativar automaticamente um incidente de reuso.
13. Consultar auditoria sem paginação/período.
14. Exportar volumes grandes ou raw JSON para Excel/PDF.
15. Usar `GridForm` como CRUD genérico desta área: ele pressupõe fetch completo e ações de incluir/editar/excluir, enquanto dispositivos exigem paginação server-side e ações de ciclo de vida.

## 14. Proposta de telas e navegação

### 14.1 Estrutura de menu

**Proposta.** Agrupar as superfícies atuais e futuras em `Configurações > Mobile`:

- Dispositivos;
- Auditoria de dispositivos;
- Logs de transmissão;
- Versões mobile;
- Sessões mobile, somente quando houver necessidade operacional global.

O `protectedRoutes` já é a fonte única usada por sidebar, busca global e router. A implementação futura deve inserir as novas rotas ali, sem criar um segundo catálogo de menu.

### 14.2 Rotas sugeridas

- `/configuracoes/mobile/dispositivos`;
- `/configuracoes/mobile/dispositivos/:id`;
- `/configuracoes/mobile/auditoria`;
- `/configuracoes/mobile/sessoes` (posterior);
- manter `/configuracoes/mobile/logs`;
- manter `/configuracoes/mobile/releases`.

### 14.3 Modelo de navegação

Recomendação:

- listagem principal de dispositivos;
- página de detalhe dedicada;
- abas no detalhe: **Resumo**, **Lojas**, **Sessões**, **Auditoria**, **Transmissões**;
- auditoria global como página independente para investigação transversal;
- sessões globais somente após o MVP.

Por que página dedicada:

- detalhes têm múltiplas fontes;
- a URL pode ser compartilhada;
- ações perigosas precisam de contexto;
- drawer/modal ficaria grande e difícil em telas menores;
- timeline e paginação devem sobreviver à navegação.

O modal continua adequado para visualizar um evento individual sanitizado.

## 15. Proposta de filtros, colunas e ações

### 15.1 Listagem de dispositivos

Filtros:

- busca por nome, `id` ou `installationId`;
- status;
- lojas autorizadas;
- plataforma;
- versão do app;
- origem do cadastro;
- última atividade antes/depois;
- última sincronização antes/depois;
- “sem loja válida”;
- “com incidente de reuso”.

Colunas:

- status;
- nome reportado;
- identificador mascarado;
- plataforma/modelo;
- versão;
- lojas autorizadas resumidas;
- origem;
- cadastrado em;
- última atividade;
- última chamada de sync;
- sessões ativas;
- ação “Ver”.

Ordenação server-side:

- default `lastSeenAt desc, id desc`;
- allowlist: nome, status, cadastro, última atividade, última sync e versão;
- `SimpleTable` deve usar `sortState`, `onSortChange` e `disableLocalSort` para não ordenar somente a página atual.

### 15.2 Detalhe

Resumo:

- identificadores mascarados com ação explícita de copiar;
- origem/provisionador;
- status e datas;
- metadados reportados;
- explicação de `lastSeenAt` e `lastSyncAt`;
- contagem de sessões por estado;
- aviso quando metadados estiverem ausentes/obsoletos.

Lojas:

- ID/nome/status da loja;
- data da associação atual;
- nenhuma alegação de loja atual/origem;
- edição só na etapa administrativa.

Sessões:

- estado derivado;
- criação, expiração, rotação, revogação e reuso;
- sem hash/token/família;
- agrupamento server-side por cadeia, se necessário.

Auditoria:

- timeline em ordem decrescente;
- rótulo, ator, data, resultado quando disponível e detalhes sanitizados;
- link para transmissões relacionadas.

### 15.3 Auditoria global

Filtros inicialmente confiáveis:

- período obrigatório;
- dispositivo;
- ator;
- tipo.

Filtros de loja/resultado/origem/versão só devem aparecer após dados estruturados. Não oferecer controles nominais sem efeito real.

### 15.4 Ações

Etapa de consulta:

- ver detalhes;
- copiar identificador;
- abrir transmissões.

Etapa administrativa:

- revogar;
- encerrar sessões;
- reativar;
- alterar lojas;
- bloquear, após semântica definida.

Cada ação deve:

- ser exibida por permissão;
- ser novamente validada no backend;
- usar modal próprio;
- exigir motivo quando alterar segurança;
- mostrar loading e impedir duplo clique;
- atualizar a linha/detalhe após sucesso;
- mostrar toast do projeto.

### 15.5 Responsividade e estados

- filtros em grid responsivo como `MobileSyncLogsPage`;
- tabela com largura mínima e scroll horizontal;
- em telas menores, cards-resumo ou colunas essenciais;
- loading no corpo, não fullscreen para paginação;
- erro com retry;
- estado inicial orientando filtros;
- vazio distinto de erro;
- status via `Tag`.

### 15.6 Exportação

Recomendado:

- Excel sanitizado da página/lista de dispositivos;
- opcionalmente PDF resumido de dispositivos, se houver necessidade real.

Não recomendado no MVP:

- PDF de auditoria;
- exportar sessões;
- raw JSON;
- exportação total ilimitada.

## 16. Proposta de permissões

O catálogo real usa `<recurso>:<ação>`, com recursos mobile em kebab-case e ações em português. O arquivo canônico é `apps/api/prisma/seed/jsons/permissions.json`; o seed é estrito e remove códigos ausentes.

### 16.1 Códigos sugeridos

| Código proposto | `useStorePermission` | Uso |
| --- | --- | --- |
| `mobile-devices:consultar` | `true` | Listagem e detalhe seguro |
| `mobile-devices:administrar` | `true` | Reativar, bloquear e alterar lojas |
| `mobile-device-audit:consultar` | `true` | Timeline e auditoria global |
| `mobile-device-sessions:consultar` | `true` | Metadados seguros de sessão |
| `mobile-device-sessions:revogar` | `true` | Encerrar sessões/revogar credenciais |

Manter `mobile:provisionarDispositivo` para o fluxo específico já existente, até decidir se ele será substituído por enrollment.

### 16.2 Regras

- `id = 0`: bypass já praticado no backend/frontend;
- grant global (`storeId = null`): todas as lojas;
- grant por loja: consulta limitada;
- mutação: exigir todas as lojas do dispositivo;
- dispositivo sem loja: somente grant global/admin;
- `PermissionGate` controla visibilidade, mas não substitui backend;
- rotas com várias `requiredPermissions` usam semântica **OU** no `PrivateRoute`;
- ações mais sensíveis não devem reutilizar apenas a permissão de consulta.

### 16.3 Dispositivo multi-loja

Decisão humana necessária:

- consulta por interseção, mostrando apenas lojas permitidas e um aviso de escopo parcial; ou
- consulta somente quando todas as lojas estão autorizadas.

Para mutações, recomenda-se sempre o segundo comportamento.

## 17. Endpoints existentes reutilizáveis

| Método e rota | Reuso futuro | Restrições |
| --- | --- | --- |
| `GET /api/mobile/devices/provision-options` | Opções em enrollment/recovery | Retorna lojas; `StoreMultiSelect` já usa `/stores/options` de forma mais genérica |
| `POST /api/mobile/devices/provision` | Fluxo controlado de recovery | Não usar em UI comum; retorna secrets |
| `POST /api/mobile/devices/:id/revoke` | Ação administrativa | Evoluir com motivo/idempotência/taxonomia |
| `POST /api/mobile/devices/register` | Nenhum reuso pela web | Público e exclusivo do app |
| `POST /api/mobile/devices/token` | Nenhum reuso pela web | Credencial do app |
| `PATCH /api/mobile/devices/me` | Nenhum reuso pela web | Atualiza somente o nome do próprio aparelho com `DeviceAuthGuard` |
| `GET /api/mobile/sync/bootstrap` | Nenhum reuso pela web | Retorna credencial offline; exclusivo do aparelho |
| `POST /api/mobile/sync/outbox` | Nenhum reuso pela web | Upload do app |
| `POST /api/mobile/sync/catalog/pull` | Nenhum reuso pela web | Pull do app |
| `GET /api/mobile-sync/logs` | Aba/link de transmissões | Adicionar filtro por instalação; payload precisa de sanitização |
| `GET /api/mobile-sync/logs/users` | Filtro de ator operacional | Não representa histórico completo do device |
| `GET /api/stores/options?permissionCode=...` | `StoreMultiSelect` | Usar o novo código de permissão |
| `GET /api/mobile-updates/android/releases` | Comparação com versões | Build instalado não existe em `MobileDevice` |

## 18. Endpoints novos necessários

Todos os endpoints administrativos devem usar `JwtAuthGuard`, `PermissionsGuard`, DTOs com whitelist e projeções seguras.

### 18.1 `GET /api/mobile/devices`

- **Finalidade:** lista paginada.
- **Filtros:** `q`, `status[]`, `platform`, `appVersion`, `registrationSource`, `storeIds[]`, intervalos de `lastSeenAt`/`lastSyncAt`, `hasActiveSession`, `hasValidStore`.
- **Paginação:** `page`, `pageSize` 1–100.
- **Ordenação:** allowlist; default `lastSeenAt desc, id desc`.
- **Permissão:** `mobile-devices:consultar`.
- **Retorno:** DTO allowlisted, lojas resumidas e contagens; sem hashes/lineage.
- **Validações:** escopo por loja; filtros de loja dentro do grant.
- **Riscos:** vazamento de loja em device multi-loja e N+1.

### 18.2 `GET /api/mobile/devices/:id`

- **Finalidade:** detalhe seguro.
- **Permissão:** `mobile-devices:consultar`.
- **Retorno:** metadados do device, provisionador resumido, lojas autorizadas, contagem de sessões/eventos e flags de lacuna.
- **Validações:** UUID e autorização após carregar lojas.
- **Riscos:** IDOR; retorno acidental de `registrationKeyHash`.

### 18.3 `GET /api/mobile/device-audit-events`

- **Finalidade:** endpoint único para auditoria global e aba por dispositivo.
- **Filtros:** período obrigatório, `deviceId`, `actorUserId`, `eventType`; loja/origem/resultado somente após estrutura adequada.
- **Paginação:** cursor `(createdAt,id)`, limite 1–100.
- **Ordenação:** somente `createdAt desc/asc`.
- **Permissão:** `mobile-device-audit:consultar`.
- **Retorno:** evento sanitizado, ator e device resumidos.
- **Validações:** período máximo, escopo de lojas e catálogo de tipos.
- **Riscos:** JSON sensível, varredura global e inferência histórica incorreta.

### 18.4 `GET /api/mobile/device-sessions`

- **Finalidade:** sessões globais ou filtradas por `deviceId`.
- **Filtros:** device, estado derivado, expiração, criação e lojas do device.
- **Paginação:** cursor ou página, limite 100.
- **Ordenação:** criação/expiração.
- **Permissão:** `mobile-device-sessions:consultar`.
- **Retorno:** identificador público, device, datas e status; nunca token/hash/família.
- **Validações:** escopo do device.
- **Riscos:** projeção acidental de `tokenHash`; consultas de estado sem índice.

### 18.5 Evolução de `POST /api/mobile/devices/:id/revoke`

- **Finalidade:** preservar rota existente com contrato administrativo.
- **Body sugerido:** `reason`, `expectedStatus`, `idempotencyKey` opcional.
- **Permissão:** `mobile-devices:administrar` ou código dedicado se produto preferir.
- **Retorno:** estado final e quantidades revogadas, sem IDs de token.
- **Validações:** todas as lojas, motivo, status esperado.
- **Segurança:** transação, idempotência e auditoria.

### 18.6 `POST /api/mobile/devices/:id/reactivate`

- **Finalidade:** tornar `ACTIVE` sem entregar credencial ao browser; o app reemite via binding existente.
- **Body:** motivo e confirmação do incidente.
- **Permissão:** `mobile-devices:administrar`.
- **Validações:** status atual, lojas ativas, binding presente e política distinta para `BLOCKED`.
- **Alterações:** limpar `revokedAt`, incrementar revisões conforme contrato, manter tokens antigos revogados, gravar evento.
- **Risco:** reativar device comprometido; não limpar binding silenciosamente.

### 18.7 `POST /api/mobile/devices/:id/block`

- **Finalidade:** bloqueio administrativo indefinido.
- **Body:** motivo.
- **Permissão:** `mobile-devices:administrar`.
- **Alterações:** `BLOCKED`, invalidação de tokens/JWT e evento.
- **Lacuna:** bloqueio temporário exige novos campos e job/regra de expiração.

### 18.8 `POST /api/mobile/devices/:id/sessions/revoke`

- **Finalidade:** encerrar credenciais sem necessariamente manter o device revogado.
- **Body:** motivo.
- **Permissão:** `mobile-device-sessions:revogar`.
- **Alterações:** revogar versões ativas e incrementar `tokenVersion`.
- **Validações:** todas as lojas e status.
- **Risco:** se o device continuar `ACTIVE`, o app público pode registrar/reemitir imediatamente; a política precisa definir se isso é desejado.

### 18.9 `PATCH /api/mobile/devices/:id/stores`

- **Finalidade:** substituir lojas autorizadas.
- **Body:** `storeIds`, motivo, revisão esperada.
- **Permissão:** `mobile-devices:administrar`.
- **Validações:** lista não vazia ou regra explícita, lojas ativas, todas no escopo do admin, concorrência otimista por `authorizationRevision`.
- **Alterações:** diff transacional, incremento da revisão e evento com adições/remoções.
- **Risco:** perda de histórico no model atual; evitar `deleteMany/createMany` cego quando for importante preservar datas.

### 18.10 Extensão de `GET /api/mobile-sync/logs`

- **Novo filtro:** `deviceInstallationId`.
- **Finalidade:** link da aba “Transmissões”.
- **Permissão:** `mobile-sync-logs:consultar`.
- **Validações:** resolver o device por `installationId` e aplicar lojas.
- **Risco:** não aceitar `MobileDevice.id` nesse filtro; sanitizar payloads.

### 18.11 `GET /api/mobile/devices/metrics` — etapa futura

- **Finalidade:** indicadores.
- **Filtros:** lojas e janela de atividade/erros.
- **Permissão:** `mobile-devices:consultar`.
- **Retorno:** agregados, não listas.
- **Risco:** agregações caras e divergência entre banco Prisma e recibos.

## 19. Componentes frontend reutilizáveis

| Componente/padrão | Arquivo | Uso recomendado | Ressalva |
| --- | --- | --- | --- |
| `Layout` | `components/Layout.tsx` | Casca e título | Reutilizar |
| `SimpleTable` | `components/table/SimpleTable.tsx` | Grades e ordenação controlada | Usar `disableLocalSort` com paginação server-side |
| `TableCard` | `components/table/TableCard.tsx` | Lista simples paginada | Não permitir opção “Tudo” em auditoria |
| `PaginationBar` | `components/table/PaginationBar.tsx` | Paginação | Fornecer opções sem `0` |
| `DateRange` | `components/inputs/DateRange.tsx` | Período | Backend deve impor janela |
| `StoreMultiSelect` | `components/inputs/StoreMultiSelect.tsx` | Filtro/seleção de lojas | Passar permissão específica |
| `DefaultSelect` | `components/inputs/DefaultSelect.tsx` | Status/plataforma/origem | Reutilizar |
| `RemoteCodeDescriptionLookup` | `components/lookup/RemoteCodeDescriptionLookup.tsx` | Device/ator pesquisável | Precisa endpoint paginado |
| `Tag` | `components/Tag.tsx` | Status e origem | Centralizar mapa de cores |
| `PermissionGate` | `components/PermissionGate.tsx` | Visibilidade de abas/ações | Backend continua obrigatório |
| `ConfirmModal` | `components/modals/ConfirmModal.tsx` | Revogação/bloqueio | Incluir motivo em modal especializado |
| `ContentLoader` | `components/loading/ContentLoader.tsx` | Loading local | Reutilizar |
| `ExportButtons`/`tableExport` | `components/table/ExportButtons.tsx`, `services/tableExport` | Exportação sanitizada | Somente página/limite explícito |
| Filtros de logs | `pages/configuracoes/mobile-sync-logs/MobileSyncLogsPage.tsx` | Estrutura visual e estados | Não copiar raw payload |
| Modal de log | `TransmissionLogDetailsModal.tsx` | Base visual de detalhe de evento | Substituir JSON cru por DTO sanitizado |
| `GridForm` actions | `components/crud/GridForm.tsx` | Referência visual para menu de ações | Não usar o CRUD completo para devices |

Não foi encontrado componente genérico isolado de menu de ação por linha. A futura tela pode usar uma célula de ação em `SimpleTable` ou extrair o padrão de `GridForm` sem importar suas suposições de CRUD.

## 20. MVP recomendado

### Etapa 0 — Decisões e contratos de segurança

- validar enrollment público e regra de todas as lojas;
- definir semântica de `REVOKED` versus `BLOCKED`;
- definir escopo de leitura em devices multi-loja;
- definir nomes das permissões;
- definir DTOs allowlisted e política de mascaramento;
- definir “última atividade” e “última sincronização” para a UI.

### Etapa 1 — Consulta

- `GET /mobile/devices`;
- `GET /mobile/devices/:id`;
- listagem com filtros de status, loja, plataforma e atividade;
- detalhe com resumo e lojas;
- contagem segura de sessões;
- sem ações destrutivas;
- sem raw JSON;
- sem indicadores complexos.

### Etapa 2 — Auditoria

- timeline paginada por dispositivo;
- auditoria global com período, device, ator e tipo;
- sanitização por tipo;
- corrigir taxonomia de pull/outbox;
- link para logs de transmissão com filtro por `installationId`;
- definir retenção inicial.

### Etapa 3 — Administração

- revogação idempotente com motivo;
- encerramento de sessões;
- reativação com política para incidente;
- atualização de lojas;
- confirmação, transação e auditoria;
- bloqueio somente após semântica aprovada.

### Etapa 4 — Indicadores

- totais por status, loja, plataforma e versão;
- inativos por janela;
- sessões ativas/expiradas;
- versões possivelmente desatualizadas com ressalva;
- falhas recorrentes com janela limitada e fonte identificada.

## 21. Evoluções futuras

1. Endpoint/heartbeat de metadados autenticado que atualize versão, build, model e SO sem reemitir credenciais.
2. Nome administrativo separado do nome reportado.
3. Enrollment pendente/aprovado, código de pareamento ou integração MDM.
4. Histórico temporal de lojas (`addedAt`, `removedAt`, ator, origem, motivo).
5. Telemetria opcional e minimizada de usuário/loja atual, somente se houver finalidade legítima.
6. Transmissão segura dos eventos locais de autenticação, com política de dados e redaction.
7. Campos estruturados de auditoria: `origin`, `result`, `storeId`, `appVersion`, `requestId`.
8. Motivo/ator/IP opcional nos tokens, após validação LGPD.
9. Push notification com token protegido e lifecycle.
10. Retenção/arquivamento e, se necessário, particionamento.
11. Métricas materializadas apenas quando volume justificar.
12. Auditoria administrativa genérica, se houver requisito transversal.
13. Suporte coerente a iOS em releases e metadados, se o produto publicar iOS.

## 22. Plano de implementação dividido em etapas

### Passo 1 — Especificação

- aprovar decisões da seção 24;
- documentar contratos de status;
- definir permissões;
- definir campos proibidos e mascaramento;
- escrever exemplos de DTOs sem secrets.

### Passo 2 — Backend de consulta

- criar controller administrativo separado e guardado;
- resolver helper único de escopo por loja;
- implementar list/detail com selects explícitos;
- adicionar testes de IDOR, admin `0`, grant global e multi-loja;
- adicionar paginação/ordenação allowlisted.

### Passo 3 — Frontend de consulta

- inserir rotas no `protectedRoutes`;
- reutilizar filtros/tabela;
- criar página de detalhe;
- estados de loading/erro/vazio;
- testes de permissões e responsividade.

### Passo 4 — Auditoria

- definir catálogo e sanitizador;
- corrigir evento de catálogo;
- implementar cursor/período;
- adicionar índices necessários;
- integrar timeline e link de transmissões;
- validar retenção.

### Passo 5 — Administração

- evoluir revogação;
- implementar encerramento de sessões;
- implementar reativação;
- implementar diff de lojas;
- adicionar modais com motivo;
- testes de concorrência, idempotência e transações.

### Passo 6 — Metadados e indicadores

- heartbeat versionado;
- build/model/SO conforme necessidade;
- métricas simples;
- comparar versão somente com regra aprovada;
- monitorar planos de execução e crescimento.

### Passo 7 — Operação

- alertas de falha/reuso;
- documentação de suporte;
- política de retenção;
- procedimento para device comprometido;
- revisão LGPD e de permissões.

## 23. Critérios de aceite para uma implementação futura

### Consulta

- usuário sem permissão não vê menu, rota nem dados;
- backend impede IDOR independentemente do frontend;
- administrador `id = 0` acessa todas as lojas;
- usuário por loja vê somente o escopo aprovado;
- nenhum endpoint administrativo retorna token, hash, binding ou verifier;
- IDs aparecem mascarados na grade;
- listagem é paginada e ordenada server-side;
- `lastSeenAt` e `lastSyncAt` têm rótulos semanticamente corretos;
- dispositivo multi-loja segue regra documentada;
- estados de loading, erro, vazio e retry funcionam.

### Auditoria

- toda consulta é paginada;
- período máximo é validado;
- timeline usa ordenação estável;
- detalhes são allowlisted;
- testes falham se chaves sensíveis aparecerem;
- evento de pull não é rotulado como outbox;
- filtros exibidos têm efeito real;
- logs operacionais permanecem em sua tela, com link contextual.

### Sessões

- status é derivado de forma consistente;
- token/hash/família não saem do backend;
- expiração, rotação, revogação e reuso são distinguíveis;
- encerramento invalida JWT curto via `tokenVersion`;
- repetição da ação não cria efeitos/eventos indevidos.

### Administração

- motivo obrigatório;
- confirmação própria, sem `window.alert/confirm/prompt`;
- permissão de ação separada de consulta;
- todas as lojas são autorizadas antes da mutação;
- ação e auditoria ocorrem na mesma transação;
- resposta não contém secrets;
- corrida entre refresh/revoke/reactivate tem testes;
- reuso comprometido exige tratamento mais restritivo;
- não existe exclusão física como ação principal.

### Performance e operação

- auditoria usa índice compatível com filtros;
- não há N+1 por dispositivo/ator/loja;
- `pageSize` máximo é aplicado no backend;
- exportação tem limite e escopo explícito;
- retenção está documentada;
- consultas críticas têm plano validado com volume representativo.

## 24. Dúvidas ou decisões que precisam de validação humana

1. O cadastro automático público e o acesso a todas as lojas quando `storeIds` está vazio são intencionais?
2. Deve existir estado `PENDING_APPROVAL`/enrollment antes de `ACTIVE`?
3. Um gestor de uma loja pode ver um dispositivo também ligado a outra loja? Quais lojas podem ser exibidas?
4. Ações exigem acesso a todas as lojas, como a revogação atual?
5. Qual a diferença operacional entre `REVOKED` e `BLOCKED`?
6. Um token revogado usado depois deve gerar incidente de reuso e mudar o status para `BLOCKED`?
7. Como reativar um `BLOCKED`: preservar binding, limpar binding ou exigir novo pareamento?
8. “Último acesso” significa rotação, qualquer request ou login do operador?
9. “Última sincronização” significa qualquer endpoint de sync ou job completo confirmado?
10. Há necessidade legítima de enviar usuário atual e loja atual ao servidor?
11. Eventos locais de login/logout/falha offline devem ser transmitidos? Com qual retenção?
12. Quais eventos e campos de auditoria devem ser considerados dado pessoal?
13. Qual prazo de retenção para audit events, tokens e recibos operacionais?
14. IP/user agent são realmente necessários, considerando LGPD?
15. A versão desatualizada deve usar `MOBILE_MIN_APP_VERSION`, release `latest`, release `required` ou build number?
16. O nome administrativo do aparelho deve ser diferente do nome reportado pelo app?
17. Deve haver suporte a iOS na área, embora releases atuais sejam Android-only?
18. É aceitável o modal atual de logs retornar payloads operacionais completos ao browser?
19. Exportação deve cobrir página atual ou todos os resultados?
20. A auditoria de ações administrativas fica apenas em `MobileDeviceAuditEvent` ou há requisito para log genérico imutável?
21. Dispositivos sem loja devem ser visíveis somente ao administrador global?
22. O endpoint `provision` continuará existindo como recuperação out-of-band ou será substituído por enrollment?

---

## 25. MVP de consulta implementado em 2026-07-28

### Escopo entregue

Foi implementada a primeira etapa exclusivamente consultiva da administração web:

- listagem paginada em `/configuracoes/mobile/dispositivos`;
- detalhe em `/configuracoes/mobile/dispositivos/:id`;
- filtros por nome, installation ID completo, status, loja autorizada, plataforma, versão do aplicativo, origem do cadastro, período de `lastSeenAt` e período de `lastSyncAt`;
- ordenação server-side por allowlist;
- resumo do dispositivo, usando `MobileDevice.name` como identificação principal e `deviceModel` como metadado técnico;
- estado atual das lojas autorizadas;
- agregados seguros de refresh tokens;
- timeline técnica paginada e sanitizada;
- acesso contextual à tela existente de logs de transmissão.

Os arquivos centrais são `apps/api/src/mobile-device/mobile-device-admin.controller.ts`, `apps/api/src/mobile-device/mobile-device-admin.service.ts`, `apps/web/src/pages/configuracoes/mobile-devices/MobileDevicesPage.tsx`, `apps/web/src/pages/configuracoes/mobile-devices/MobileDeviceDetailsPage.tsx` e `apps/web/src/routes/protectedRoutes.tsx`.

### Endpoints administrativos

- `GET /api/mobile/devices`: listagem paginada, filtros e ordenação remota;
- `GET /api/mobile/devices/:id`: detalhe, lojas atuais e agregados seguros de credenciais;
- `GET /api/mobile/device-audit-events`: timeline paginada, período máximo de 90 dias e sanitização por tipo;
- `GET /api/mobile-sync/logs` foi estendido com o filtro opcional e semanticamente explícito `deviceInstallationId`; o alias legado `deviceId` permanece aceito.

A correlação de transmissão usa explicitamente `MobileDevice.installationId = mobile_event_receipts.device_id`. O ID interno de `MobileDevice` não é usado nessa correlação (`apps/api/src/mobile-sync/mobile-sync.receipts.repository.ts`, `apps/web/src/pages/configuracoes/mobile-devices/MobileDeviceDetailsPage.tsx`).

### Permissões e regra multi-loja

Foram adicionadas ao catálogo real:

- `mobile-devices:consultar`, com `useStorePermission: true`;
- `mobile-device-audit:consultar`, com `useStorePermission: true`.

O `PermissionsGuard` continua responsável pela existência do grant e o service administrativo reaplica o escopo por loja. O administrador `id = 0` mantém o bypass existente e um grant com `storeId = null` é global.

Para grants restritos foi adotada a política conservadora de **cobertura integral**: o dispositivo só é consultável quando todas as suas associações atuais em `MobileDeviceStore` pertencem às lojas permitidas ao usuário. Dispositivos sem loja também não são expostos a grants restritos. Assim, um usuário com acesso a apenas parte das lojas não recebe o dispositivo, seus agregados ou sua timeline; o mesmo resultado `404` é usado no detalhe para impedir IDOR e enumeração de escopo (`apps/api/src/mobile-device/mobile-device-admin.service.ts`).

### Sanitização e dados omitidos

As respostas são DTOs explícitos formados a partir de `select` Prisma. A listagem retorna somente o installation ID mascarado. O detalhe retorna o installation ID completo para correlação e cópia, mas a interface o mantém mascarado até uma ação explícita.

O resumo de credenciais usa apenas `count` e `aggregate`; os tokens não são carregados para a aplicação. Foram deliberadamente omitidos:

- refresh token e `tokenHash`;
- `registrationKeyHash`;
- `familyId` e `replacedByTokenId`;
- verifier, secrets e material de login offline;
- `tokenVersion`; `authorizationRevision` é retornada somente no detalhe como metadado seguro para controle otimista das ações;
- payloads e cabeçalhos de autorização;
- detalhes JSON brutos de `MobileDeviceAuditEvent`;
- contagens ou nomes de lojas que não pertençam integralmente ao escopo.

O sanitizador de auditoria usa allowlist por `eventType`. Eventos de rotação e reuso não retornam IDs de família, hashes ou qualquer material da credencial. Tipos desconhecidos recebem metadados vazios, em vez de repassar `details` (`apps/api/src/mobile-device/mobile-device-admin.service.ts`).

### Fora do escopo preservado

Na etapa consultiva permaneciam fora do MVP: revogação, reativação, bloqueio, alteração de lojas, encerramento de sessões, exclusão, provisionamento, edição web do nome, push notifications, loja atual, usuário atual e históricos que o modelo não registra. A seção 26 registra as ações adicionadas posteriormente.

Na etapa consultiva descrita nesta seção, nenhum endpoint administrativo executava `create`, `update`, `delete`, emissão ou revogação. A evolução posterior e deliberadamente acionável está documentada na seção 26; ela continua sem alterar schema Prisma, migrations, registro automático, bootstrap, login offline, outbox ou sincronização quando nenhuma ação administrativa é executada.

### Observações de performance

Listagem e auditoria têm `pageSize` máximo de 100. A auditoria exige período explícito de até 90 dias e usa a ordenação estável `createdAt + id`. Lojas são carregadas por seleção aninhada, atores por relação selecionada e credenciais por agregação, evitando N+1 e a materialização dos refresh tokens. Nenhum índice foi adicionado neste MVP: a timeline usa o índice existente `MobileDeviceAuditEvent(deviceId, createdAt)` e a associação por loja usa o índice existente `MobileDeviceStore(storeId)`. Planos de execução com volume representativo continuam recomendados antes de ampliar períodos ou exportações.

---

## 26. Administração segura e transmissões incorporadas — 2026-07-28

### 26.1 Diagnóstico que orientou a implementação

O `DeviceJwtStrategy` consulta `MobileDevice`, `status`, `tokenVersion`, `authorizationRevision` e as associações atuais de `MobileDeviceStore` em toda autenticação do JWT curto. Por isso:

- uma mudança de lojas tem efeito imediato no escopo validado pelo servidor;
- `authorizationRevision` deve ser incrementada para invalidar o snapshot de autorização do bootstrap e detectar concorrência;
- não é necessário incrementar `tokenVersion` apenas por alteração de lojas;
- JWTs curtos anteriores deixam de funcionar quando `tokenVersion` é incrementado;
- o registro automático existente pode reemitir uma nova família quando o dispositivo está `ACTIVE`, a mesma `installationId` é apresentada e o hash do binding local corresponde a `registrationKeyHash`.

Foi corrigida uma ambiguidade necessária ao encerramento administrativo de credenciais. Um refresh token apenas marcado com `revokedAt`, enquanto o dispositivo continua `ACTIVE`, agora produz `device_refresh_invalid` e permite que o mobile use `/mobile/devices/register` com o mesmo binding. Tokens com `rotatedAt` ou `reusedAt` continuam sendo tratados como reuso e bloqueiam o dispositivo. Dispositivos `REVOKED` ou `BLOCKED` continuam retornando seus erros administrativos próprios. Assim, encerrar credenciais não transforma uma recuperação normal em falso incidente de reuso (`apps/api/src/mobile-device/mobile-device.service.ts`).

### 26.2 Permissões

Foram adicionadas ao catálogo canônico, ambas com `useStorePermission: true`:

- `mobile-devices:administrar`;
- `mobile-device-sessions:revogar`.

`mobile-devices:consultar` não autoriza mutações. O bypass do administrador `id = 0` foi preservado. A API recalcula o escopo em cada ação; `PermissionGate` serve apenas para apresentação.

Para qualquer mutação, um grant por loja precisa cobrir **todas** as lojas atuais do dispositivo. Alterar lojas também exige cobertura de todas as novas lojas. Um dispositivo sem loja só pode ser administrado pelo administrador `0` ou por grant global. Falta de cobertura é tratada como dispositivo não encontrado quando o ID veio da rota, reduzindo enumeração e IDOR.

O endpoint de revogação já existia e manteve sua rota. Para compatibilidade, `mobile:provisionarDispositivo` ainda pode executar somente essa revogação legada; a nova interface usa exclusivamente `mobile-devices:administrar`. Provisionamento não autoriza alteração de lojas, autorização ou encerramento de credenciais.

### 26.3 Endpoints e transições

| Método e rota | Permissão | Efeito |
| --- | --- | --- |
| `PATCH /api/mobile/devices/:id/stores` | `mobile-devices:administrar` | Aplica diff das lojas, preserva associações inalteradas e incrementa `authorizationRevision` |
| `POST /api/mobile/devices/:id/revoke` | `mobile-devices:administrar` ou compatibilidade legada de provisionamento | `ACTIVE -> REVOKED`, revoga refresh tokens, incrementa `tokenVersion` e `authorizationRevision` |
| `POST /api/mobile/devices/:id/authorize` | `mobile-devices:administrar` | `REVOKED/BLOCKED -> ACTIVE`, preserva binding e tokens antigos revogados |
| `POST /api/mobile/devices/:id/sessions/revoke` | `mobile-device-sessions:revogar` | Revoga credenciais ainda utilizáveis, incrementa `tokenVersion` e mantém o status `ACTIVE` |

Todas as rotas validam UUID, whitelist do body, justificativa, escopo integral por loja e estado/revisão esperados. As operações usam transações com isolamento `Serializable`. Um `expectedAuthorizationRevision` desatualizado retorna `409 Conflict`. Repetições que já alcançaram o estado desejado não incrementam revisões nem criam eventos.

`BLOCKED` não é convertido silenciosamente em `REVOKED`. Sua autorização exige `expectedStatus: BLOCKED`, possui confirmação reforçada na interface e preserva `reusedAt` e a família comprometida no histórico.

### 26.4 Comportamento do mobile depois das ações

- **Revogação:** status passa a `REVOKED`, JWT curto e refresh tokens deixam de funcionar e o app mantém a mesma instalação/outbox, exibindo a necessidade de liberação administrativa.
- **Autorização:** status volta a `ACTIVE`; nenhum token é enviado ao navegador. Na tentativa seguinte, o app apresenta a mesma `installationId` e registration key local a `/register`; o servidor valida o binding, revoga qualquer credencial antiga remanescente e emite uma família nova diretamente ao mobile.
- **Encerramento de credenciais:** o device permanece `ACTIVE`. O refresh antigo retorna `device_refresh_invalid`; o mobile já trata esse código reexecutando o registro da instalação com o binding existente. Uma nova família é emitida sem criar outro `MobileDevice`.
- **Alteração de lojas:** o guard usa imediatamente as associações atuais. O bootstrap seguinte recebe a nova `authorizationRevision` e o novo escopo. Nome, status, binding, tokens e `installationId` não são alterados.

Enquanto nenhuma ação administrativa é executada, registro, rotação, bootstrap, login offline, outbox e sincronização seguem o fluxo anterior.

### 26.5 Auditoria administrativa

Foram adicionados os tipos estruturados:

- `device_stores_updated`;
- `device_revoked`;
- `device_authorized`;
- `blocked_device_authorized`;
- `device_sessions_revoked`.

Os eventos registram ator, justificativa, estado anterior/novo, lojas afetadas e revisões quando aplicáveis. O sanitizador da timeline usa allowlist para esses tipos. Tokens, hashes, registration key, verifier, authorization header e credenciais offline não são gravados nem retornados.

### 26.6 Transmissões incorporadas

A aba `Transmissões` passou a renderizar filtros, paginação, tabela e modal dentro de `MobileDeviceDetailsPage`. O carregamento é sob demanda porque o painel só é montado quando a aba é aberta.

O filtro preferencial do endpoint é `deviceInstallationId`; a correlação permanece:

```text
MobileDevice.installationId = pdtconnect.mobile_event_receipts.device_id
```

O backend resolve primeiro o `MobileDevice` por `installationId`, reaplica `mobile-devices:consultar` com cobertura integral e depois aplica o escopo independente de `mobile-sync-logs:consultar` aos recibos. A aba inicia sem IDs de loja explícitos para que esse segundo escopo seja aplicado automaticamente; uma seleção manual continua limitada às lojas permitidas para logs. A consulta segue paginada, com máximo de 100 itens e filtros por período, status, rotina, usuário e loja. A tela independente de logs continua funcional e aceita o alias legado `deviceId`.

Foram compartilhados o client de API, tipos, construtor de colunas/status, `SimpleTable`, `PaginationBar` e `TransmissionLogDetailsModal`. Uma sanitização defensiva recursiva remove chaves relacionadas a authorization, token, password, secret, hash, verifier, credential e cookie, além de ocultar padrões Bearer e tokens `pdt_device_` em textos.

### 26.7 Identificador após reinstalação

`expo-application ~7.0.8` já está instalado e expõe `Application.getAndroidId()`. O app Android atual usa API mínima 24. Em Android 8 ou superior, o valor é específico da combinação aparelho, usuário e chave de assinatura; pode mudar após restauração de fábrica ou troca da chave de assinatura. O build release recebe a assinatura por variáveis operacionais, enquanto debug usa outra chave. No iOS essa API não está disponível.

Não foi implementado um fingerprint nesta etapa porque isso exigiria:

- novo campo/migration e política de retenção LGPD;
- envio adicional no enrollment;
- hash/derivação server-side e rotação compatível;
- tratamento de chaves debug/release, reset e iOS;
- regras cuidadosas para não unir instalações legítimas diferentes.

Uma evolução futura pode armazenar um HMAC server-side de `ANDROID_ID + package + versão do derivador`, apenas como sinal pseudônimo de possível duplicidade. Ele não deve substituir `installationId`, participar do binding/autenticação, reativar aparelhos, reaproveitar credenciais ou fundir históricos automaticamente.

### 26.8 Limitações preservadas

Não foram adicionados exclusão física, bloqueio temporário, edição web do nome, troca de binding, alteração do provisionador, entrega de secrets ao browser ou unificação automática de instalações. Não foi necessária migration ou novo índice.

---

## Conclusão

As tabelas atuais são suficientes para uma área útil de **consulta, estado, lojas autorizadas, credenciais seguras, timeline técnica e ações administrativas controladas**, desde que as respostas sejam projetadas e sanitizadas. Usuário atual, loja atual, push, hardware, histórico completo de associações e consolidação pós-reinstalação continuam exigindo novas decisões e, em vários casos, mudanças de modelo/processo.

A área mantém a política conservadora de cobertura integral das lojas e nunca entrega material de credencial ao navegador. Revogação, autorização e encerramento atuam somente quando solicitados, preservando os fluxos normais do mobile no restante do tempo.
