# Autenticação offline, identidade do dispositivo e sincronização

Para consultar, revogar, autorizar e administrar lojas pela Web, veja o [contrato administrativo](../../api/mobile-device-administration.md). Ele mantém as permissões, revisões e efeitos de credenciais separados do fluxo de sincronização descrito aqui.

O [contrato de registro e credenciais](../../api/mobile-device-credentials.md) reúne as cinco operações HTTP, suas respostas e os testes com PostgreSQL descartável.

## Identidades independentes

O PDT Connect mantém duas identidades separadas:

- a sessão online ou offline identifica o operador, suas permissões, lojas e preferências;
- a credencial do dispositivo autentica exclusivamente bootstrap, catálogos e upload da outbox.

O botão **Sincronizar** nunca usa o login ou a senha digitados na tela. O logout remove somente a sessão do operador; a credencial do dispositivo permanece no `expo-secure-store`, permitindo sincronização sem usuário logado.

## Registro automático

Na primeira sincronização, inclusive em uma instalação limpa, o cliente:

1. recupera ou gera uma `installationId` persistente;
2. gera um binding aleatório de 256 bits e o guarda no SecureStore;
3. chama `POST /api/mobile/devices/register`, sem JWT de usuário;
4. guarda o refresh token e a chave verificadora recebidos no SecureStore;
5. rotaciona o refresh token por um access token curto de dispositivo;
6. executa o bootstrap completo de lojas, usuários, permissões e catálogos.

O servidor persiste somente HMACs do binding e do refresh token. Repetir o registro com a mesma `installationId` e binding reusa o dispositivo e emite outra credencial, encerrando as anteriores. O escopo de lojas existente é preservado. Binding divergente e dispositivo `BLOCKED` ou `REVOKED` são recusados e auditados. O cliente preserva a identidade ao tratar a recusa.

Depois de uma liberação administrativa explícita, uma nova sincronização revalida a mesma `installationId`. O provisionamento administrativo zera o binding anterior para permitir que o mesmo aparelho estabeleça um novo binding; a outbox local não é apagada.

## Controles do endpoint público

- rate limit por IP e por `installationId`;
- UUID e DTO validados;
- binding e tokens criptograficamente aleatórios;
- somente hashes/HMACs persistidos no PostgreSQL auxiliar;
- rotação e detecção de reuso de refresh token;
- access token curto com escopos apenas `mobile:*`;
- limite configurável de dispositivos ativos;
- versão mínima configurável do app;
- escopo somente para lojas ativas do dispositivo;
- bootstrap somente de usuários ativos e habilitados para mobile;
- auditoria de registro, reemissão, recusa, rotação e revogação.

O rate limit em memória protege uma instância da API. Em implantação com várias réplicas, use o rate limiter distribuído do gateway ou troque o armazenamento por Redis.

## Configuração e rollout

1. Publique a API e aplique, nesta ordem, as migrations Prisma:

   - `20260714120000_mobile_device_auth`;
   - `20260714160000_auto_mobile_device_registration`.

2. Configure segredos estáveis e diferentes em produção:

   - `MOBILE_DEVICE_JWT_SECRET`;
   - `MOBILE_DEVICE_AUTH_SECRET`.

3. Revise:

   - `MOBILE_DEVICE_AUTO_REGISTRATION_ENABLED`;
   - `MOBILE_DEVICE_REGISTRATION_RATE_LIMIT`;
   - `MOBILE_DEVICE_REGISTRATION_WINDOW_SECONDS`;
   - `MOBILE_DEVICE_MAX_ACTIVE_DEVICES`;
   - `MOBILE_MIN_APP_VERSION`.

4. Publique development build/APK. O Expo Go não contém o módulo nativo do worker.

Instalações antigas sem credencial são registradas automaticamente, mantendo SQLite, outbox e preferências existentes. As migrations mobile 017, 018 e 019 são manuais e executadas pelo migrator na abertura. A migration 018 também repara instalações em que `user_version` avançou sem a tabela `sync_jobs` ter sido criada; a 019 adiciona a origem manual e o progresso por operação.

## Endpoints

- `POST /api/mobile/devices/register`, público e limitado;
- `POST /api/mobile/devices/token`, rotação de refresh token;
- `GET /api/mobile/sync/bootstrap`, token de dispositivo;
- `POST /api/mobile/sync/outbox`, token de dispositivo;
- `POST /api/mobile/sync/catalog/pull`, token de dispositivo;
- `POST /api/mobile/devices/:id/revoke`, JWT administrativo e permissão;
- `POST /api/mobile/devices/provision`, recuperação administrativa explícita.

O token de dispositivo não é aceito como sessão web nem nos endpoints administrativos.

## Modal e cancelamento

Enquanto o job estiver `PENDING`, `RUNNING`, `WAITING_NETWORK`, `WAITING_AUTH`, `RETRY` ou `CANCELLING`, um modal montado no layout raiz bloqueia a interface. Ele não fecha por backdrop ou botão voltar. Ao retornar ao foreground, consulta o status real no SQLite e reaparece se o job continuar ativo.

**Cancelar sincronização** grava `cancel_requested_at` e muda o job para `CANCELLING`. A engine consulta esse estado antes de fases e lotes, aborta HTTP quando possível e termina a transação SQLite atual antes de marcar `CANCELLED`. ACKs já confirmados, checkpoint e outbox pendente são preservados. O worker nativo recebe o estado visual de cancelamento; se a execução não alcançar um ponto seguro em 20 segundos, WorkManager/UIDT é cancelado e a retomada continua protegida pela idempotência.

O modal exibe progresso persistido por operação. Produtos são confirmados em lotes de 500 e o contador só avança depois do commit SQLite. Usuários, lojas, permissões, catálogos auxiliares e outbox usam o total recebido pela API ou calculado uma única vez a partir do payload integral.

## Início exclusivamente manual

Somente uma ação explícita do usuário cria jobs, sempre com `trigger_source = 'user'`. Login online/offline, logout, troca de loja, abertura do app, retorno ao foreground, conectividade e timers não criam sincronizações. A antiga tarefa periódica é desregistrada e sua definição residual é inerte para permitir a limpeza segura de instalações atualizadas.

Ao abrir ou retornar ao app, o cliente pode reenfileirar apenas um job manual já persistido. Isso é retomada do mesmo `job_id`, não criação automática de novo trabalho.

As transações de escrita usam um coordenador FIFO único. A camada externa abre `withExclusiveTransactionAsync`, os repositórios internos recebem o executor transacional e os ACKs de cada lote da outbox são confirmados no mesmo commit.

## Android e iOS

No Android 14 ou superior, o módulo tenta User-Initiated Data Transfer; quando indisponível, usa WorkManager com trabalho único, conectividade, backoff, persistência e execução foreground com notificação. Nos Android anteriores usa WorkManager.

No iOS, a execução em background continua apenas durante o tempo concedido pelo sistema. A sincronização periódica foi desativada por decisão de produto; ao reabrir o app, um job manual existente é retomado do SQLite. Encerramento forçado pelo usuário não permite garantia de continuidade.

## Teste em aparelho real

A partir da raiz do repositório:

```powershell
cd .\apps\mobile
pnpm run android --device
```

Roteiro mínimo:

1. Em instalação limpa, não faça login e toque em **Sincronizar**; confirme ausência de formulário de credenciais e criação automática do dispositivo.
2. Após o bootstrap, ative modo avião, faça logout e valide login offline com dois usuários sincronizados.
3. Inicie nova sincronização, teste backdrop, voltar, menu e troca de rota; a interface deve continuar bloqueada.
4. Cancele durante download, upload, espera de rede e retry; observe `CANCELLING` e depois `CANCELLED`.
5. Retome e confirme que ACKs, cursor e outbox pendente não foram perdidos ou duplicados.
6. Bloqueie a tela, abra outro app, remova dos recentes e reinicie o aparelho, diferenciando os cenários.
7. Revogue o dispositivo na API; confirme mensagem administrativa e ausência de novo cadastro com a mesma identidade.
8. Libere-o administrativamente e confirme reemissão somente depois dessa intervenção.

Políticas agressivas de bateria e encerramento forçado podem impedir execução imediata. Nesses casos, persistência e lease permitem retomar o job manual ao reabrir o aplicativo, mas não existe garantia válida de execução contínua no iOS ou após force-stop explícito.
