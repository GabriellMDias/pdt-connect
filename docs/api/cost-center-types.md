# Tipos de rateio de centros de custo

O [OpenAPI de centros de custo](../references/api/cost-centers.openapi.json) inclui as cinco operações de manutenção de tipos de rateio. O [controller](../../apps/api/src/adm/cost-centers/cost-centers.controller.ts), os [DTOs](../../apps/api/src/adm/cost-centers/dto/create-cost-center-type.dto.ts) e o [serviço](../../apps/api/src/adm/cost-centers/cost-centers.service.ts) são as fontes do contrato. A Web usa o [cliente da feature](../../apps/web/src/pages/configuracoes/cadastro/cost-center-types/hooks/useCostCenterTypesCrud.ts). As rotas de sincronização ficam no [guia de importações ERP](cost-center-imports.md).

## Autorização e respostas

Todas as rotas abaixo têm o prefixo `/api/cost-centers`, JWT de usuário e `PermissionsGuard`. As concessões são independentes; ter consulta não permite manter o cadastro. Os guards atuais verificam a permissão global, sem restringir os itens às lojas do operador.

| Operação | Permissão `cost-center-types:` | Sucesso |
| --- | --- | --- |
| `POST /create-cost-center-type` | `incluir` | `201`, registro criado ou confirmado pela mesma chave |
| `PATCH /update-cost-center-type/:id` | `editar` | `200`, registro atualizado |
| `DELETE /delete-cost-center-type/:id` | `excluir` | `200`, registro removido do PDT |
| `GET /find-all-cost-center-types` | `consultar` | `200`, lista com `costCenterTypeItems` |
| `GET /find-one-cost-center-type/:id` | `consultar` | `200`, registro; corpo vazio quando ausente |

POST, PATCH, DELETE e consulta individual retornam somente os campos do tipo: `id`, `description`, `activeStatus`, `id_costcentertype_vr`, `codcencus_sankhya`, `useParticipationStore`, `useParticipationCostCenter` e `verified`. A listagem acrescenta os itens, cada um com `id`, `costCenterTypeId`, `costCenterId`, `storeId`, `percentage` e `participation`. A consulta individual ausente conserva o HTTP `200` sem corpo e sem Content-Type JSON; não há objeto a validar nesse caso.

`activeStatus` e `codcencus_sankhya` aceitam NULL na persistência. Os quatro campos de conteúdo dos itens também aceitam NULL em dados históricos. Consulte as referências de [CostCenterType](../references/database/finance.md#publiccostcentertype) e [CostCenterTypeItem](../references/database/finance.md#publiccostcentertypeitem).

## Entrada e regras de rateio

A criação exige descrição, os três booleanos `verified`, `useParticipationStore` e `useParticipationCostCenter` e uma lista não vazia de itens. No POST e no PATCH, `costCenterId` e `storeId` devem representar inteiros de 1 a 2147483647. Texto numérico continua aceito. Frações, booleanos e valores fora do intervalo geram `400` antes da gravação.

Ao digitar o código da loja, o [formulário Web](../../apps/web/src/pages/configuracoes/cadastro/cost-center-types/components/CostCenterTypeRateioForm.tsx) exibe a descrição da [opção de loja](stores.md#seletores-web). Se ela for nula, vazia ou só tiver espaços, usa o nome da loja. Se os dois campos estiverem em branco, exibe `-`. O item continua enviando o ID da loja.

Por percentual, todos os itens devem informar `percentage >= 0` e a soma arredondada para duas casas deve ser 100. Por participação, todos omitem ou anulam `percentage` e informam `participation`. Tanto `true` como `false` são válidos. Misturar itens percentuais com itens sem percentual gera `400`.

Os DTOs usam conversão explícita: números em strings são convertidos, e `@Type(() => Boolean)` segue a conversão JavaScript. Assim, a string `"false"` é convertida para `true`. Clientes devem enviar booleanos JSON. O exemplo percentual `33.333 + 66.667` é aceito pelo arredondamento atual. Os schemas descrevem a forma tipada; regras agregadas e coerção são verificadas pelo HTTP e pelo serviço.

`activeStatus` omitido ou NULL na criação resulta em `true` no PDT. `id_costcentertype_vr` positivo reaproveita o ID informado no ERP; quando ausente, o serviço calcula `max(id) + 1`. `codcencus_sankhya` é opcional. Campos extras do body são removidos pelo pipe global.

O PATCH usa `PartialType`. Um body vazio preserva o registro. `costCenterTypeItems` omitido ou NULL preserva os itens; um array vazio gera `400`. Um array válido substitui integralmente os itens no PDT, gerando novos IDs. `activeStatus: null` persiste NULL no PDT e envia situação ativa (`1`) ao ERP. O ID no caminho usa `ParseIntPipe`.

### Vínculo com o VRMaster na edição

O [PATCH](../../apps/api/src/adm/cost-centers/dto/update-cost-center-type.dto.ts) distingue o ID que o operador consultou do novo destino de uma troca.

| Campo opcional | Efeito |
| --- | --- |
| `expectedVrTypeId` | Inteiro JSON com o ID VR visto na leitura. A API compara o valor com o vínculo do PDT e descarta o campo antes de persistir. Divergência gera `409`. |
| `id_costcentertype_vr` | Inteiro positivo de 32 bits. Aceita também a conversão de texto numérico. Repetir o ID atual continua válido. Para mudar o vínculo, omita `description`, `activeStatus` e qualquer lista de substituição. Misturar a troca com esses campos gera `409`. |

NULL e frações nesses dois campos geram `400`. A [Web](../../apps/web/src/pages/configuracoes/cadastro/cost-center-types/components/CostCenterTypeRateioForm.tsx) exibe o ID somente para leitura e envia apenas `expectedVrTypeId` como referência do vínculo. Se o ID estiver ausente, bloqueia o envio. Em caso de conflito, **recarregue a listagem, confira o destino e reabra a edição**. Repetir no formulário aberto mantém a referência antiga.

Para trocar o vínculo pela API, confira previamente o destino no ERP. Por exemplo, para mover do ID 51 para o 52, envie `{"expectedVrTypeId":51,"id_costcentertype_vr":52}`. A troca altera somente o vínculo local e pode acompanhar flags locais. A API preserva os itens e recibos e não verifica a existência do destino no ERP. Após reler o cadastro, envie a edição separadamente com `expectedVrTypeId` igual a 52.

Clientes antigos podem omitir `expectedVrTypeId`. Nesse caso a proteção começa na primeira leitura da API durante o PATCH. A conferência cobre o ID atual, sem detectar edições de conteúdo sob o mesmo ID nem uma troca desfeita antes da verificação. Atualize a API antes da Web, pois versões antigas ignoram o campo.

## Chave de criação manual

No POST com ID automático, o cliente pode enviar um UUID v4 no cabeçalho HTTP `Idempotency-Key`. A [Web](../../apps/web/src/pages/configuracoes/cadastro/cost-center-types/components/CostCenterTypeRateioForm.tsx) gera a chave no primeiro envio e a mantém em memória enquanto o formulário estiver aberto, inclusive após erros ou edição dos dados. Se o navegador não conseguir gerar a chave, a Web bloqueia o envio. Cancelar, fechar ou recarregar a página perde a chave. Uma nova inclusão recebe outra chave, mesmo com dados iguais. O PATCH continua sem chave.

Reenvie **a mesma chave, com o mesmo usuário e os mesmos dados**. O servidor confere a permissão a cada envio. O [recibo](../../apps/api/src/adm/cost-centers/manual-type-receipts.ts) distingue o conteúdo após conversão dos DTOs e aplicação dos valores padrão, incluindo a ordem dos itens. UUID inválido ou chave junto com ID externo explícito gera `400`. Trocar o autor ou os dados após a reserva gera `409`. Sem chave, cada POST com ID automático pode criar outro cadastro.

| Estado do [recibo](../references/database/integration.md#pdtconnectmanual_cost_center_type_receipts) no VRMaster | Resultado do reenvio |
| --- | --- |
| Apenas o cabeçalho foi reservado | Retoma o mesmo ID se o cabeçalho estiver intacto, sem itens, sem vínculo local e com `pdt_started_at` nulo. |
| `pdt_started_at` preenchido e `pdt_type_id` nulo | `409`. A tentativa no PDT pode ter sido confirmada. Exige conferência mesmo se o vínculo tiver mudado ou se a gravação local tiver falhado. |
| `pdt_type_id` confirmado | `201` com o tipo já salvo se o ID, os dados e itens locais e o cabeçalho externo ainda corresponderem. Divergência gera `409`. A API não regrava os itens nem compara alterações posteriores nos itens do ERP. Se houver [aviso pendente](#recuperação-do-aviso), tenta concluí-lo. |

### Preparação e compatibilidade

Aplique a [migration de pendências](../../apps/api/prisma/migrations/20261219090000_pending_cost_center_type_notification/migration.sql) no PostgreSQL do PDT antes de atualizar a API. A tabela começa vazia. Confira as permissões de leitura, inserção e exclusão da API. Não há preenchimento para cadastros antigos. Em caso de retorno à API anterior, preserve a tabela e confira as pendências antes de reativar a recuperação. Evite processar a mesma tentativa em versões diferentes.

O [bootstrap](../../apps/api/src/db/pg/pdtconnect.bootstrap.service.ts) cria `pdtconnect.manual_cost_center_type_receipts` no banco da integração. Com `PDTCONNECT_BOOTSTRAP=false`, provisione a tabela antes de liberar a Web. Além do acesso às tabelas de negócio, a API precisa de `USAGE` no schema, `SELECT`, `INSERT` e `UPDATE (pdt_started_at, pdt_type_id)` na tabela. Sem a tabela, o POST com chave falha antes de criar o cabeçalho. O POST sem chave continua independente dela.

Atualize todas as instâncias da API antes da Web e confira se o proxy encaminha o cabeçalho. Versões anteriores ignoram a chave. Cada chave identifica uma única tentativa no banco da integração. Não há preenchimento retroativo nem expiração automática. Na [restauração](../operations/backup-restore.md), preserve os recibos junto com os tipos e itens do VRMaster. [ADR 0013](../adr/0013-recibos-de-criacao-manual-de-rateio.md)

## Gravação entre PDT e ERP

**Criação com ID automático.** O cadastro manual e a [importação Sankhya](cost-center-imports.md#sankhya-para-vrmaster-e-pdt) compartilham a reserva de ID no VRMaster. A transação lê `max(id) + 1` em `READ COMMITTED` após obter o bloqueio e cria o cabeçalho `tipocentrocusto`. A confirmação libera a reserva antes da gravação local. Se o POST informar um ID, o serviço reutiliza o cabeçalho e só o atualiza após o PDT aceitar o cadastro.

**Gravação manual.** Com o ID externo definido, POST e PATCH que sincronizam o ERP usam o mesmo [bloqueio de sessão por tipo](../../apps/api/src/adm/cost-centers/cost-center-vr-locks.ts). O serviço aguarda antes de gravar no PDT e mantém a sessão até concluir a sincronização no VRMaster. Outros tipos podem avançar em paralelo. Uma edição somente de flags locais dispensa o bloqueio. A coordenação exige a mesma sessão PostgreSQL entre transações e só abrange processos que usam a mesma chave no mesmo banco.

O PATCH com `id_costcentertype_vr` usa o bloqueio do ID anterior mesmo quando a troca é apenas local. Por isso, precisa da conexão com o VRMaster. Após a espera, a transação do PDT relê e bloqueia a linha com `FOR UPDATE` antes de substituir itens ou mudar o vínculo. Se outro PATCH já trocou o ID, a edição em espera recebe `409` sem gravar em nenhum banco. Uma exclusão nesse intervalo gera `404`. [Como editar ou trocar o vínculo](#vínculo-com-o-vrmaster-na-edição)

1. Com chave, a reserva cria o recibo e o cabeçalho juntos. Sob o bloqueio por tipo, a API confirma `pdt_started_at` no VRMaster antes de chamar o Prisma. Nenhuma transação do ERP fica aberta durante a gravação local de tipo e itens.
2. Na criação com chave, a transação final bloqueia e confere novamente o cabeçalho, exige lista vazia e insere os itens sem apagar dados. Confirma `pdt_type_id` na mesma transação. Para PATCH e POST sem chave, a atualização do cabeçalho existente e a substituição dos itens enviados continuam juntas. Se o ERP rejeitar qualquer passo ou o commit, o estado anterior dessa transação é preservado.
3. O POST cria a [notificação interna](notifications.md) depois da confirmação no ERP. O aviso usa o ID do PDT. No momento da gravação, a API seleciona os usuários ativos com `notifyCostCenterType` e o usuário administrativo de ID zero quando presente, sem repetir destinatários.

No ERP, percentual ausente vira zero. A exclusão do tipo atua somente no PDT.

### Correspondência dos centros no VRMaster

**A lista enviada deve ter correspondência integral.** Para cada `costCenterId`, a API consulta o mesmo ID em `centrocusto` com `nivel = 3` e os três campos de hierarquia preenchidos. A conferência vale para os dois modos de rateio, inclusive para centros repetidos e itens com participação falsa. A situação de atividade do centro não entra nesse filtro.

| Quando a correspondência falta | O que fazer |
| --- | --- |
| Na conferência inicial | `409` com a posição do item, contando a partir de 1. A API não cria cabeçalho ou recibo nem altera o cadastro. Confira o centro no ERP e o ID escolhido no PDT antes de reenviar. |
| Após reservar o cabeçalho e antes de iniciar a criação no PDT | `409`. A reserva permanece. Com chave, corrija o mapeamento e reenvie os mesmos dados enquanto `pdt_started_at` estiver nulo. Sem chave, confira o ID reservado antes de reaproveitá-lo. |
| Na inserção de um item, após salvar no PDT | `409` informando que o PDT foi salvo. O VRMaster desfaz a transação dos itens e preserva o cabeçalho anterior ou a reserva automática. O POST não confirma o recibo nem emite aviso. Corrija o mapeamento e [edite o registro salvo](#falhas-e-retomada-manual). |

A API consulta os IDs em lote antes da gravação. Na transação final, cada inserção lê a hierarquia e precisa gravar exatamente uma linha. A consulta não bloqueia o catálogo contra mudanças externas posteriores. O PATCH sem substituição de itens e a repetição de um POST já confirmado dispensam nova conferência dos centros.

Versões anteriores podiam confirmar um rateio parcial ou vazio no ERP. Registros históricos permanecem como estão até a conciliação. As [importações ERP](cost-center-imports.md) têm regras próprias.

### Recuperação do aviso

**Se a Web informar que o rateio foi salvo e o aviso não pôde ser confirmado, mantenha o formulário aberto e reenvie os mesmos dados.** A Web reutiliza a chave. A API só conclui o aviso se o recibo do VRMaster e o cadastro ainda passarem pelas [conferências de reenvio](#chave-de-criação-manual).

- No POST com chave, a API grava a [pendência](../references/database/finance.md#publicpendingcostcentertypenotification) junto com o tipo e os itens locais. A pendência só indica que o aviso ainda precisa de conferência. O recibo do ERP é que confirma a gravação dos itens.
- Após confirmar os itens, a API remove a pendência, cria o aviso e registra os destinatários na mesma transação do PDT. Uma falha desfaz as três operações. Sem destinatários, a pendência termina sem aviso. Adesões posteriores e exclusões da caixa não geram nova entrega.
- A recuperação depende de reenvio. Não há processamento em segundo plano. POST sem chave, PATCH e recibos anteriores à migration não recuperam avisos. Se o formulário foi fechado, o cadastro mudou ou o recibo está incompleto, confira os dois bancos antes de qualquer intervenção.
- Se a interrupção ocorreu depois do commit do aviso, consulte a caixa de entrada. SSE e e-mail são disparados após o commit e não são repetidos pelo reenvio.

Na conciliação, compare `PendingCostCenterTypeNotification.requestId` e `costCenterTypeId` no PDT com `request_id` e `pdt_type_id` do recibo manual no VRMaster. Confira o vínculo externo e os dados antes de concluir que o aviso é devido. Pendências sem confirmação do ERP permanecem para revisão. A exclusão do tipo remove a pendência. [ADR 0014](../adr/0014-aviso-pendente-de-rateio.md)

### Falhas e retomada manual

| Falha observada | Estado e possibilidade de recuperação |
| --- | --- |
| Espera de 5 s para reservar o ID ou gravar o tipo | `409` antes da gravação no PDT. A espera pela reserva ocorre antes de inserir o cabeçalho. Ao aguardar o tipo, o cabeçalho automático já pode existir. |
| FK local inválida na criação | `400`. O cabeçalho automático pode ficar sem tipo no PDT. Após conferir o ID e corrigir o item, um POST com aquele `id_costcentertype_vr` reaproveita o cabeçalho. |
| FK local inválida na edição | `400`. A transação local restaura tipo e itens anteriores antes da sincronização ERP. |
| Outro sistema alterou o cabeçalho ou já incluiu itens antes da conferência final com chave | `409`. A versão do PDT pode já existir. O POST preserva os dados externos. Confira os dois lados antes de editar. |
| O ERP rejeita a inserção ou o commit dos itens após a gravação local | `500`. O PDT mantém a nova versão. No ERP, o cabeçalho automático recém-criado permanece sem itens. No PATCH ou POST com ID informado, o cabeçalho e os itens anteriores continuam juntos. A criação interrompida não emite aviso. |
| Perda da resposta do commit dos itens ou falha ao gravar o aviso | O cliente pode receber `500` mesmo com o tipo e os itens salvos nos dois bancos. Para [recuperar o aviso](#recuperação-do-aviso), repita o POST com a mesma chave, autor e dados. |
| POST para um ID ERP já vinculado no PDT | `409` de unicidade antes de alterar o cabeçalho existente ou seus itens. |
| O maior ID do VRMaster foi apagado e `max(id) + 1` repete um ID com recibo manual | Na criação com chave nova, `409` desfaz a reserva. Confira exclusões e restaurações antes de prosseguir. |
| Exclusão de tipo com itens | `400`, mantém os registros. Tipo histórico sem itens pode ser excluído, mantendo o cabeçalho ERP. |

**Após erro ou perda da resposta, confira a listagem antes de abrir outra inclusão.** Se o formulário continuar aberto, repetir os mesmos dados mantém a [chave da tentativa](#chave-de-criação-manual).

1. Se houver recibo pendente, localize o cabeçalho e os itens por `vr_type_id` no ERP. No PDT, compare o vínculo `id_costcentertype_vr`, a descrição, a situação e a distribuição por centro e loja. Um vínculo ausente pode ter sido alterado. Não conclua que a criação falhou apenas pela ausência do vínculo.
2. Se o cadastro existir no PDT e a versão local for a correta, corrija a causa e reenvie pelo PATCH a lista completa e os campos que precisam de sincronização. A Web envia situação e itens na edição. Para reenviar a descrição, inclua-a no PATCH da API.
3. Para reaproveitar um cabeçalho vazio comprovadamente sem vínculo e sem criação local, use o POST explícito sem chave após conciliação. A edição e o POST explícito não atualizam o recibo da tentativa anterior. Não apague o recibo para liberar outra criação.

JWT ausente/inválido retorna `401`; concessão insuficiente, `403`; IDs malformados e rateios inválidos, `400`; edição/exclusão ausente, `404`. Conflitos únicos retornam `409`, falhas externas não tratadas retornam `500`. Os erros JSON têm `statusCode`, `message` textual ou array e `error` opcional.

Os bancos confirmam separadamente. Uma desconexão no commit deixa o resultado incerto e pode liberar o bloqueio da sessão. Antes de qualquer recuperação real, confira os dois bancos e obtenha autorização para o ambiente e a ação. [Pendências de rateio](../implementation-plan.md#próximos-incrementos-de-documentação)

## Verificação e limites

`pnpm test:contracts` executa os [cenários HTTP](../../apps/api/test/cost-center-types.http.cjs) com JWT, permissões, serviço, notificações, Prisma e `PgService` reais. O helper descartável aplica as migrations do PDT e cria um segundo banco PostgreSQL 16 para o ERP. A [estrutura sintética mínima](../../apps/api/test/support/cost-center-allocation.sql) cobre somente as consultas desse fluxo. A role de execução não tem CREATE. As respostas JSON são confrontadas com o OpenAPI, e o corpo vazio da consulta ausente é verificado separadamente.

Os testes conferem os dois bancos, concorrência em criações e edições, rollback na inserção e no commit, reutilização de cabeçalho e reconciliação por PATCH. A [jornada de reenvio pela Web](../testing.md#tipos-de-rateio-e-efeitos-entre-bancos) cobre a falha ao gravar o aviso e a recuperação pelo mesmo formulário até a consulta da caixa. Sankhya e e-mail externos são bloqueados. A homologação do ERP real, do proxy e de outros sistemas que gravam nele segue a [H-03](../human-actions.md#h-03). A [evidência inicial](../validation/2026-11-16-cost-center-types.md) registra o comportamento anterior à transação de substituição.
