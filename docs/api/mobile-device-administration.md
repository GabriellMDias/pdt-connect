# Administração de dispositivos Mobile

Este guia descreve a administração existente pela Web e API. O [OpenAPI gerado](../references/api/mobile-device-admin.openapi.json) contém as sete operações, entradas, respostas e erros. O [controller](../../apps/api/src/mobile-device/mobile-device-admin.controller.ts) declara o contrato; o [serviço](../../apps/api/src/mobile-device/mobile-device-admin.service.ts) mantém escopo, transações, revisão e sanitização. API de Dispositivos e Web de Configurações são as áreas responsáveis.

Uma instalação do coletor é um `MobileDevice`; suas credenciais de sincronização são diferentes da sessão de usuário da Web e do login offline. As lojas autorizadas não representam a loja atualmente selecionada no aparelho. Registro automático, rotação e uso da credencial pelo Mobile continuam no [guia de autenticação](../applications/mobile/device-authentication.md).

## Operações e permissões

Todas usam JWT de usuário e o prefixo `/api/mobile`. Todas as respostas de sucesso são **200**, inclusive os POSTs. Usuário `id=0` mantém o bypass existente; os testes usam usuários comuns e concessões persistidas.

| Método e caminho | Permissão | Efeito |
| --- | --- | --- |
| `GET /devices` | `mobile-devices:consultar` | Lista paginada, com installation ID mascarado |
| `GET /devices/{id}` | `mobile-devices:consultar` | Detalhe, resumo de credenciais e capacidades administrativas |
| `PATCH /devices/{id}/stores` | `mobile-devices:administrar` | Troca de lojas ativas e incremento de `authorizationRevision` |
| `POST /devices/{id}/revoke` | `mobile-devices:administrar` **ou** `mobile:provisionarDispositivo` | Revogação do dispositivo e dos refresh tokens ainda não revogados |
| `POST /devices/{id}/authorize` | `mobile-devices:administrar` | Autorização explícita de instalação `REVOKED` ou `BLOCKED`; não emite tokens |
| `POST /devices/{id}/sessions/revoke` | `mobile-device-sessions:revogar` | Encerra refresh tokens elegíveis de instalação ativa |
| `GET /device-audit-events` | `mobile-device-audit:consultar` | Auditoria paginada com metadados permitidos por tipo de evento |

Cada operação resolve seu próprio escopo. Uma concessão sem loja é global; concessões por loja precisam cobrir **todas as lojas atuais** do dispositivo. Dispositivos sem lojas só são visíveis com escopo global. Consulta, administração, encerramento de credenciais e auditoria são permissões independentes.

Dispositivo inexistente ou fora do escopo retorna o mesmo **404**, sem revelar sua existência. Solicitar um filtro de loja não autorizado ou adicionar uma loja fora do escopo administrativo retorna **403**. Na troca de lojas, o operador precisa cobrir tanto o conjunto atual quanto o solicitado. A presença de uma loja permitida não libera um dispositivo compartilhado com outra loja.

## Entradas, revisão e efeitos

A listagem aceita nome parcial, installation ID completo, status, lojas, plataforma, versão, origem e períodos de atividade/sincronização. `page` começa em 1; `pageSize` é de 1 a 100, padrão 20. Ordenação é restrita aos campos declarados no DTO. `storeIds` aceita parâmetros repetidos ou CSV e normaliza inteiros positivos, removendo duplicatas e elementos inválidos; se nenhum restar, o filtro não é aplicado. Isso preserva a normalização existente, sem prometer rejeição estrita desse filtro.

O bootstrap aplica `whitelist` e `transform` antes do pipe do controller. Campos extras são removidos nessa primeira etapa; `forbidNonWhitelisted` no controller não garante sua rejeição no HTTP atual. Conversões de números e normalização de listas permanecem existentes. UUID, limites, enum, ordem de datas e campos obrigatórios são validados.

As ações administrativas exigem justificativa de 3 a 300 caracteres após trim, sem caracteres de controle. A revogação preserva a exceção legada: body ausente ou `{}` é aceito, registrando uma razão padrão. A Web exige justificativa também nesse caso. Não insira segredos ou dados pessoais desnecessários no texto livre; a sanitização de auditoria não é um detector de segredos digitados em uma justificativa.

`expectedAuthorizationRevision` é opcional no contrato compatível; a Web envia a revisão obtida no detalhe. Divergência retorna **409** com `code=device_authorization_revision_conflict` e, quando disponível, `currentAuthorizationRevision`. A autorização também recebe `expectedStatus` (`REVOKED` ou `BLOCKED`); status divergente retorna `device_status_conflict`. O consumidor deve atualizar o detalhe e pedir nova decisão, sem reenviar cegamente a mutação.

- **Lojas:** conjunto não vazio, somente lojas ativas existentes. IDs são normalizados e deduplicados. Conjunto equivalente retorna `changed=false`, após validar a revisão. Alteração e auditoria são atômicas e incrementam a revisão uma vez.
- **Revogação:** `ACTIVE` passa a `REVOKED`, recebe `revokedAt`, incrementa `tokenVersion` e revisão e revoga refresh tokens. Já `REVOKED` retorna `changed=false` antes de conferir a revisão. `BLOCKED` retorna `blocked_device_requires_explicit_authorization`; não é convertido silenciosamente em revogado.
- **Autorização:** valida status/revisão, passa a `ACTIVE`, limpa `revokedAt`, incrementa as duas versões e audita. Já `ACTIVE` retorna `changed=false` antes dessas conferências. A recuperação de credencial segue o fluxo do Mobile; esta resposta nunca contém um novo token.
- **Encerramento de credenciais:** somente `ACTIVE`, caso contrário `device_not_active`. Revoga tokens não revogados, não rotacionados e não reutilizados; incrementa `tokenVersion` quando há alteração, preservando status e revisão. Sem tokens elegíveis retorna `changed=false`, após conferir a revisão.

As mutações usam transações `Serializable`. O teste de revisão obsoleta não comprova todos os entrelaçamentos simultâneos. Não foi acrescentada política automática de retry para conflitos de serialização nesta rodada.

## Respostas e auditoria

A listagem mascara o installation ID; o detalhe autorizado revela o ID completo, autor de provisionamento, datas, contadores de credenciais e `administration.canAdminister/canRevokeSessions`. Ausência é representada por **null**, não por objetos vazios, nos campos anuláveis documentados. Tokens, hashes e chaves de registro ficam fora da projeção de resposta.

A auditoria exige `deviceId`, `initialDate` e `finalDate`, com até **90 dias inclusivos em UTC**. A data final inclui o dia inteiro; datas invertidas são inválidas. `eventType` pode restringir o tipo de evento. Ela consulta `MobileDeviceAuditEvent`, e não os recibos de transmissão do schema `pdtconnect`. [Referência das tabelas](../references/database/README.md)

Metadados usam allowlist por tipo; tipos desconhecidos e eventos de rotação/reuso retornam objeto vazio. IDs de lojas em metadados históricos são filtrados pelo escopo atual do auditor. O ator contém apenas ID/nome ou null. Isso permite investigar eventos sem devolver detalhes técnicos arbitrários armazenados em JSON.

## Consumidor Web e validação

A [feature Web](../../apps/web/src/pages/configuracoes/mobile-devices) mantém `MobileDevicesPage`, `MobileDeviceDetailsPage`, `DeviceActionModal` e `EditDeviceStoresModal`. São composições privadas da feature; use o [catálogo de componentes](../components/README.md) para primitivas compartilhadas. O [cliente existente](../../apps/web/src/pages/configuracoes/mobile-devices/api.ts) envia revisão/status e preserva `message`, status HTTP e `code` ao tratar erros. Visibilidade e botões não substituem a autorização da API.

Os modais reinicializam a justificativa ao abrir. A confirmação exige ao menos três caracteres após trim; a edição de lojas também exige seleção não vazia. Para liberar `BLOCKED`, a interface exige digitar `AUTORIZAR`. Durante envio, confirmação, cancelamento e fechamento por backdrop ficam desabilitados. Esses estados pertencem à feature; a verificação HTTP continua aplicando os limites completos do DTO. O detalhe apresenta lojas/credenciais/auditoria em seções próprias, com mensagens de vazio e erro existentes, sem promover os modais a componentes genéricos.

`pnpm test:contracts` exporta os dois domínios sem providers ativos e executa HTTP real com JWT, guards, serviços, Prisma e PostgreSQL 16 descartável. O [teste do domínio](../../apps/api/test/mobile-device-admin.http.cjs) verifica as sete operações, permissões separadas, escopo completo, DTOs, 409 sem escrita parcial, repetição idempotente, recuperação de bloqueio, encerramento de credenciais, rollback da mutação se a auditoria falhar e sanitização. O [teste OpenAPI](../../apps/api/test/mobile-device-admin-openapi.test.cjs) também rejeita respostas incompletas e tipos incorretos nos objetos anuláveis.

Os testes não executam AppModule, seed de inicialização, integração ERP real ou aparelho. Registro/refresh da credencial, outbox e navegação Web completa não são cobertos por esta prova. Não foram alterados permissões, migrations, serviço de negócio ou contratos de sync. [Estratégia e isolamento](../testing.md)
