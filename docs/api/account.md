# Conta do próprio usuário

O [AccountController](../../apps/api/src/config/users/account.controller.ts) usa a identidade resolvida pelo JWT para consultar o perfil e trocar sua senha. Reutiliza o [UsersService](../../apps/api/src/config/users/users.service.ts); não expõe o cadastro administrativo de usuários por essas rotas. [OpenAPI parcial](../references/api/account.openapi.json) · [Dicionário de User](../references/database/identity.md#publicuser)

## Acesso e respostas

| Método e rota sob `/api` | Contrato atual |
| --- | --- |
| `GET /account/me` | Retorna o perfil do ID resolvido pelo guard, sem permissão administrativa adicional. IDs enviados na query não mudam o alvo |
| `PATCH /account/password` | Confere a senha atual e a confirmação, altera somente a credencial da própria identidade e retorna `{ message: "Senha alterada com sucesso" }` com `200` |

Ambas exigem JWT válido, usuário ativo e `codigoUsuarioVrMaster` presente. Código zero não equivale a `NULL`. A flag `mobileEnabled=false` não impede esse acesso Web. Usuário desativado, sem vínculo ou token inválido recebe `401` antes de validar o body ou gravar. Uma exclusão antes do guard também resulta em `401`; os `404` declarados pelo controller/serviço dependem de o usuário desaparecer após a validação da identidade. O ensaio não força essa corrida.

O perfil é uma instância de [UserEntity](../../apps/api/src/config/users/entities/user.entity.ts), serializada pelo interceptor compartilhado. Contém ID, identidade estável, nome, e-mail, vínculo VRMaster, flags de notificação/atividade/Mobile, versão/data da credencial e criação. `password` é excluído e as permissões não são anexadas por esse endpoint. Instantes chegam em ISO. Não remova os campos existentes ao adaptar o consumidor Web, que utiliza somente uma projeção de ID, nome e e-mail.

## Entrada e efeitos da troca

`currentPassword`, `newPassword` e `confirmNewPassword` são strings obrigatórias e não vazias. Nova senha e confirmação precisam de pelo menos seis caracteres. Não há trim, limite máximo ou política adicional nesse DTO. O pipe descarta campos extras: `id`, `userId`, `password` ou `credentialVersion` enviados no body não mudam a identidade nem os campos escritos.

A confirmação é conferida antes da senha atual. DTO inválido ou confirmação diferente retorna `400`; senha atual incorreta retorna `401`. Esses erros mantêm hash, versão e data. Em sucesso, o serviço grava hash bcrypt com custo 10, incrementa `credentialVersion` e atualiza `credentialUpdatedAt` na mesma operação Prisma. O ID, `identitySubject`, perfil e outros usuários permanecem preservados; a resposta não contém hash ou novo token.

A política atual aceita a mesma senha como nova e aceita seis espaços, pois não os remove. Repetir uma troca cuja senha permaneceu igual gera novo hash e outro incremento de versão. Repetir com uma senha atual já substituída falha na comparação; não trate o PATCH como operação idempotente.

O [JwtStrategy](../../apps/api/src/auth/strategy/jwt.strategy.ts) consulta a identidade e seu estado, mas não compara a versão da credencial. Portanto o JWT comum emitido antes da troca continua aceito até outro motivo de recusa, como expiração ou desativação. Incrementar o contador não equivale a encerrar todas as sessões. Fluxos Mobile e de integração têm contratos próprios e não são certificados por esta prova.

Uma falha SQL na atualização retorna `500` e preserva os valores anteriores; retry explícito pode concluir depois de remover a causa. A leitura/comparação da senha e a gravação são etapas separadas. O ensaio comprova a atomicidade da atualização do hash/versão/data, não exclusão mútua entre duas trocas concorrentes.

## Consumo e validação

O [cliente Web](../../apps/web/src/services/account.ts) envia Bearer e os três campos. [AuthProvider](../../apps/web/src/context/AuthProvider.tsx) carrega o perfil; [ChangePasswordModal](../../apps/web/src/components/modals/ChangePasswordModal.tsx) envia a troca, exibe a mensagem e fecha sem novo login. Isso preserva o JWT já mantido pela aplicação.

Seis cenários HTTP usam login/JWT, DTOs, serializer, serviço, bcrypt, Prisma e PostgreSQL 16 reais, com contas sintéticas e sem banco existente. Verificam identidade/escopo, ausência de hash nas respostas, validação/erros sem efeitos, versão e autenticação após troca, semântica de repetição/espaços e rejeição SQL com retry. As respostas são validadas contra o contrato exportado sem conexões. O portal apenas apresenta a referência; não executa troca de senha. [Evidência](../validation/2026-11-18-account.md)

Política de senha, revogação de sessões, concorrência e homologação da jornada Web ficam no [plano](../implementation-plan.md#próximos-incrementos-de-documentação). Mudanças nessas decisões exigem compatibilidade com os clientes e não fazem parte desta documentação do comportamento vigente.
