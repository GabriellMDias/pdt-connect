# Registro e credenciais do PDT Mobile

O [controller](../../apps/api/src/mobile-device/mobile-device.controller.ts) expõe cinco operações sob `/api/mobile/devices`. O [OpenAPI gerado](../references/api/mobile-device-credential.openapi.json) deriva dos DTOs e decorators desses endpoints. O serviço mantém os efeitos de credenciais e o escopo de lojas. O uso no coletor fica no [guia de autenticação](../applications/mobile/device-authentication.md).

| Operação | Autenticação e resposta de sucesso | Efeito |
| --- | --- | --- |
| `GET /provision-options` | JWT de operador com `mobile:provisionarDispositivo`, `200` | Lista lojas ativas cobertas pela concessão do operador |
| `POST /provision` | Mesmo JWT e permissão, `201` | Cria ou reprovisiona a instalação nas lojas autorizadas. Entrega refresh token e chave verificadora |
| `POST /register` | Binding da instalação no body, `201` | Registra ou reemite a credencial de uma instalação ativa |
| `POST /token` | Refresh token no body, `201` | Rotaciona o refresh e emite JWT de dispositivo válido por 15 minutos |
| `PATCH /me` | JWT de dispositivo, `200` | Atualiza o nome e retorna `name`, `updatedAt` e `changed` |

## Registro e reemissão

`installationId` é UUID. `registrationKey` é base64 com 32 bytes gerados pela instalação. `platform` aceita `android` ou `ios`. O pipe global remove campos extras e converte os tipos declarados nos DTOs antes de chamar o serviço.

Na criação automática, `storeIds` omitido ou vazio seleciona todas as lojas ativas com ID positivo. Uma lista explícita precisa conter lojas ativas existentes. Quando a instalação já possui lojas, o registro conserva esse escopo e o nome administrativo. A reemissão incrementa `tokenVersion`, encerra os refresh tokens anteriores e entrega uma nova credencial. `deviceId` e a chave verificadora permanecem estáveis para essa instalação. A chave recebida precisa corresponder ao binding persistido.

O provisionamento por operador exige escopo sobre todas as lojas solicitadas. Reprovisionar uma instalação a torna `ACTIVE`, substitui as lojas, incrementa as revisões e remove o binding anterior. A administração deve considerar esses efeitos ao liberar novamente um aparelho. [Administração de dispositivos](mobile-device-administration.md)

## Rotação, reuso e recusas

A rotação marca o token anterior, cria um sucessor na mesma família e registra a auditoria na transação Prisma. Reutilizar um token rotacionado bloqueia o dispositivo, incrementa `tokenVersion` e `authorizationRevision` e revoga a família. O JWT emitido antes do bloqueio passa a ser recusado pelo guard. Uma credencial revogada sem rotação retorna `device_refresh_invalid` e permite o fluxo existente de reemissão para a instalação ativa.

| Condição | Resposta atual |
| --- | --- |
| DTO, UUID ou binding inválido | `400` |
| Loja explícita inválida/inativa | `400`, `device_store_scope_unavailable` |
| Binding divergente | `403`, `device_registration_key_mismatch` |
| Registro em instalação bloqueada ou revogada | `403`, `device_blocked` ou `device_revoked` |
| Refresh ausente no banco, revogado ou expirado | `401`, com `device_refresh_invalid` ou `device_refresh_expired` |
| Reuso de refresh já rotacionado | `401`, `device_refresh_reused` na recusa sequencial. A corrida de reivindicação também retorna `401`, com mensagem sem `code` nesse ramo |
| Versão inferior a `MOBILE_MIN_APP_VERSION` | `426`, `mobile_app_update_required` |
| Limite do guard público atingido | `429` |
| Registro automático desabilitado ou limite de dispositivos ativos atingido | `503`, `device_auto_registration_disabled` ou `active_device_limit_reached` |

O rate limit é mantido em memória por instância e considera IP e `installationId`. A janela e o limite vêm das configurações existentes. No registro, o guard executa antes da validação do DTO. O JWT de operador tem finalidade e payload próprios e é recusado em `PATCH /me`.

## Persistência e validação

O banco armazena HMACs do binding e do refresh token. As respostas de emissão contêm material secreto para a instalação. O aplicativo guarda esse material no SecureStore. A auditoria registra os eventos e os metadados previstos pelo serviço. [Tabelas do domínio](../references/database/mobile.md)

`pnpm test:contracts` executa a exportação isolada e os testes HTTP com login, guards, JWT, Prisma e PostgreSQL descartável. Os testes consultam o estado persistido depois das operações e confrontam as respostas com o OpenAPI. A execução no coletor, o SecureStore e a retomada pelo worker têm o [roteiro de aparelho](../applications/mobile/device-authentication.md#teste-em-aparelho-real).
