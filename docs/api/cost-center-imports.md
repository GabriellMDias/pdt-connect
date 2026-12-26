# Importação de centros de custo e tipos de rateio

As três rotas são POST com prefixo `/api/cost-centers`. O serviço seleciona as fontes e os filtros. As chamadas dispensam body e retornam uma lista JSON com status `201`, inclusive quando ela está vazia. [OpenAPI](../references/api/cost-centers.openapi.json) · [Controller](../../apps/api/src/adm/cost-centers/cost-centers.controller.ts) · [Serviço](../../apps/api/src/adm/cost-centers/cost-centers.service.ts)

| Operação | Acesso na API | Resposta `201` |
| --- | --- | --- |
| `POST /get-cost-center-vr` | Sem guard de autenticação | Centros de nível 3 do VRMaster com `id`, `description` e `activeStatus` |
| `POST /get-cost-center-type-vr` | JWT e `cost-center-types:editar` | Tipos agrupados com `id_costcentertype_vr`, `description`, `activeStatus` e `items` |
| `POST /get-cost-center-snk` | JWT e `cost-center-types:editar` | Centros vinculados nesta execução, inclusive retomadas, com `CODCENCUS` inteiro e `DESCRCENCUS` textual |

O acesso das rotas protegidas é global. JWT ausente ou inválido retorna `401`, e a falta da permissão de edição retorna `403`. A rota sem guard altera o PDT mesmo sem JWT. O alcance pela infraestrutura de produção e a política para os consumidores existentes estão na H-05. [Ações humanas](../human-actions.md#h-05)

## VRMaster para PDT

A importação de centros lê `centrocusto` de nível 3. O estado ativo vem de `id_situacaocadastro = 1`. O PDT insere ou atualiza pela chave do ERP e conserva os centros que existem somente localmente.

A importação de tipos reúne as linhas por ID externo. O join exige correspondência dos três componentes do centro com um registro de nível 3, de modo que um cabeçalho ERP sem itens correspondentes fica fora da resposta. Cada item contém `costCenterId` inteiro, `storeId` inteiro ou nulo e `percentage` numérico ou nulo. O `PgService` converte `numeric` do PostgreSQL em número JSON.

O serviço atualiza descrição e situação do tipo local. Flags locais e o código Sankhya do tipo já existente são preservados. Para cada item, procura o primeiro correspondente à combinação tipo, centro e loja, grava o percentual da origem e define `participation=false`. Os itens que ficaram somente no PDT permanecem no cadastro.

As duas importações gravam em etapas sem uma transação por lote. Uma falha retorna `500`. Um item com loja inexistente, por exemplo, pode deixar o cabeçalho e as gravações anteriores no PDT. [Dicionário](../references/database/finance.md#publiccostcentertypeitem)

## Sankhya para VRMaster e PDT

A ação [Sincronizar tipos (SNK)](../../apps/web/src/pages/configuracoes/cadastro/cost-center-types/hooks/useCostCenterTypesCrud.ts) e a [rotina agendada `syncDadosVR`](../../apps/api/src/config/code-jobs/code-jobs.service.ts) usam a mesma importação. O adapter abre uma sessão, consulta `TSICUS` para o pai `201300` e situação ativa e encerra a sessão antes de reservar uma conexão do VRMaster. Uma consulta vazia retorna `[]` imediatamente.

Se todos os códigos já constarem em `CostCenterType.codcencus_sankhya` no PDT, a resposta é `[]` sem acessar o VRMaster. Havendo pendências, o serviço aguarda o [bloqueio de sessão da importação](../../apps/api/src/adm/cost-centers/cost-center-vr-locks.ts) no VRMaster e relê os vínculos no PDT. Assim, se a Web concluir o vínculo enquanto o job aguarda, o job ignora esse código. Repetições do mesmo código no lote também são ignoradas após o primeiro vínculo.

Para cada código ainda sem vínculo, a API consulta o [recibo de importação](../references/database/integration.md#pdtconnectsankhya_cost_center_type_receipts) no schema auxiliar do VRMaster. Cada banco da integração mantém um recibo por `CODCENCUS` e um único código por ID de tipo copiado. O recibo comprova a gravação no ERP. O vínculo no PDT indica a conclusão local.

1. **Sem recibo**, uma transação [reserva o próximo ID](cost-center-types.md#gravação-entre-pdt-e-erp), insere o cabeçalho ativo com percentual, copia todos os itens do tipo `21` e grava o recibo. Pelo menos um item deve corresponder a um centro de nível 3 pelas três colunas do centro.
2. **Com recibo**, a API confere a cópia pelo ID registrado. Reutiliza o cabeçalho e os itens originais, mesmo se o modelo `21` mudou. Não procura tipos por semelhança de descrição.
3. Nos dois casos, o serviço reimporta centros e tipos pelos fluxos acima. O VRMaster conserva a cópia completa e o PDT importa apenas itens com correspondência. A API confere novamente a cópia após a reimportação, antes de gravar o vínculo.
4. Uma transação do PDT associa o código ao tipo somente se o campo estiver livre e grava a [notificação interna](notifications.md#stream-e-efeitos-após-gravar) com os destinatários. A mensagem usa o **ID do VRMaster**. Sem destinatários, o vínculo é confirmado sozinho. O serviço só dispara SSE e inicia o envio opcional de e-mail após a confirmação local. Se outro processo já fez a mesma associação, o código sai da resposta e nenhum novo aviso é criado.

A [conferência da cópia](../../apps/api/src/adm/cost-centers/cost-center-vr-import.ts) compara o SHA-256 do código e descrição recebidos, ID de destino, campos do cabeçalho e itens ordenados com os respectivos centros de nível 3. Inclui repetições, itens sem correspondência, lojas nulas e a representação textual dos percentuais. O recibo guarda o resumo e os identificadores, sem duplicar os itens. A comparação serve para detectar alterações entre tentativas.

O serviço reutiliza a mesma conexão VRMaster para todo o lote. Entre a confirmação no ERP e o vínculo local, a sessão mantém o bloqueio da importação sem manter uma transação ERP aberta. Ao terminar, inclusive em caso de erro, o serviço libera o bloqueio ou descarta a conexão se não conseguir confirmar a liberação. Isso exige uma conexão que preserve a sessão PostgreSQL entre transações. Instâncias antigas, outros sistemas e as duas rotas de importação direta do VRMaster ficam fora dessa coordenação.

### Falhas e retomada

| Falha | Resposta e efeito |
| --- | --- |
| Login ou consulta recusados pelo Sankhya | `401` no login ou `400` na consulta. A resposta pode repassar a mensagem do provedor. A consulta recusada ainda tenta encerrar a sessão. |
| Espera de 5 s por um dos bloqueios | `409`. Na espera pela importação, nenhum código do lote foi gravado por essa chamada. Na espera pelo ID, o código atual ainda não foi copiado e os anteriores podem estar concluídos. O limite vale por aquisição. |
| Falta tabela ou permissão para ler ou inserir o recibo | `500`. A consulta interrompe o fluxo ou a transação desfaz a cópia. Confira a preparação do schema antes de repetir. |
| O VRMaster rejeita a cópia dos itens | `500`. A transação desfaz o cabeçalho e os itens daquele código. Não há recibo novo. |
| Modelo vazio ou sem correspondência de nível 3 | `404`. A transação ERP é desfeita antes da reimportação local. |
| Erro na reimportação após confirmar o ERP | `500`. O recibo e a cópia permanecem. Pode haver gravações parciais no PDT. |
| Tipo local ausente ou vínculo conflitante | `404` por tipo ausente ou `409` por código em outro tipo ou tipo com outro código. O vínculo existente é preservado e a tentativa rejeitada não emite aviso. |
| Cópia ausente ou alterada, entrada divergente ou reutilização de ID já registrado por outra importação | `409`. A tentativa não cria outro tipo nem conclui o vínculo. Se a divergência surgiu durante a reimportação, as atualizações locais anteriores podem permanecer. |
| O banco rejeita a gravação da notificação ou a confirmação local | A transação do PDT desfaz a associação e a notificação. O recibo, a cópia e a reimportação anterior permanecem. |

**Interrupção ou perda da resposta.** Com os dois bancos íntegros e a mesma versão nos processos, corrija a causa e repita a sincronização pela Web ou aguarde o job. Códigos concluídos continuam vinculados. Para os que ainda vêm ativos do Sankhya, a próxima execução consulta o recibo mesmo se a resposta do commit ERP se perdeu. Não há repetição automática dentro da requisição. Um código que deixou de vir na consulta exige conferência separada.

**Conflito de dados.** Coordene a verificação com a rotina agendada. Em ambiente autorizado, compare o código no Sankhya, o ID do recibo, `tipocentrocusto` e `centrocustoitem` com `id_costcentertype_vr`, `codcencus_sankhya` e a notificação no PDT. Se o maior ID foi excluído, `max(id) + 1` pode repetir um ID registrado. Preserve o recibo e investigue a divergência antes de qualquer correção. Retirar um vínculo manualmente pode provocar sua recriação na próxima sincronização se a cópia ainda conferir.

### Preparação e compatibilidade

- O [bootstrap](../../apps/api/src/db/pg/pdtconnect.bootstrap.service.ts) cria a tabela no schema auxiliar `pdtconnect` e mantém os recibos existentes. Com `PDTCONNECT_BOOTSTRAP=false`, provisione a tabela pela definição do bootstrap antes de habilitar a importação. A conexão operacional precisa de `USAGE` no schema e `SELECT` e `INSERT` na tabela de recibos, além das permissões anteriores. Revise a visibilidade da tabela para as fontes de relatórios.
- Antes de atualizar, identifique importações antigas interrompidas. O bootstrap não reconstrói recibos de cópias anteriores. Sem recibo e sem vínculo, uma nova execução pode criar outro ID. Evite versões misturadas durante a sincronização e suspenda os disparos da Web e do job ao voltar para uma versão sem recibos.
- Restaure os recibos junto com os tipos e itens do ERP. Após recuperação isolada de um banco, confira os dois lados antes de retomar o job. O [backup do PDT](../operations/backup-restore.md) cobre apenas o banco próprio. Os recibos permanecem após o sucesso e não expiram automaticamente.
- Os dois bancos confirmam separadamente. Outros sistemas ainda podem alterar o ERP após a última conferência. O recibo não garante a entrega de SSE ou e-mail após uma queda. [Decisão de arquitetura](../adr/0012-recibos-de-rateio-sankhya.md) · [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)

## Verificação

`pnpm test:contracts` exercita a [importação HTTP](../../apps/api/test/cost-center-import.http.cjs) com PostgreSQL 16 descartável e um servidor Sankhya sintético em loopback. As respostas são validadas contra o OpenAPI gerado. A [evidência inicial](../validation/2026-11-16-cost-center-imports.md) registra o comportamento anterior às transações por código.
