# Consolidação mensal do Resultado Diário

A consolidação combina os valores operacionais do PDT, a configuração das linhas e os lançamentos contábeis do VRMaster em leitura. Os valores confirmados ficam em `MonthlyResult`. A situação e os responsáveis ficam em `MonthlyResultConsolidation`. [OpenAPI](../references/api/daily-result-consolidation.openapi.json) · [Valores mensais](../references/database/finance.md#publicmonthlyresult) · [Situação mensal](../references/database/finance.md#publicmonthlyresultconsolidation)

## Operações e acesso

Os caminhos partem de `/api/dre`. Todas as rotas exigem JWT e a concessão indicada. O guard verifica o código ativo. A competência e a loja vêm da requisição. Sem JWT válido, o status é `401`. Sem a concessão, é `403`.

| Método e caminho | Concessão | Resultado |
| --- | --- | --- |
| `POST /consolidation/dry-run` | `dre:consolidar` | `201` com período, situação fiscal e prévia por linha |
| `POST /consolidation/confirm` | `dre:consolidar` | `200` com totais, contagens de gravação e confirmação |
| `GET /monthly-result-consolidations` | `dre:consultar` | `200` com uma situação por loja e mês |
| `POST /monthly-result-consolidations/reverse` | `dre:consolidar` | `200` com situação de estorno e contagens de linhas mensais |

As competências aceitam `YYYY-MM` ou `YYYY-MM-DD`. O dia informado é descartado, e o mês da resposta usa `YYYY-MM-01`.

## Simulação e checagem fiscal

Simulação e confirmação exigem integração contábil fiscal finalizada em todos os dias da competência. A verificação lê `contabilidade.integracao`. Cada dia precisa ter ao menos um registro, e todos os valores de `fiscal` daquele dia precisam ser verdadeiros. Uma pendência retorna `400` com `fiscalIntegration.missingDates` e `fiscalIntegration.notFinalizedDates`. Os demais erros de validação seguem o formato padrão da API.

A simulação aceita `lineIds` em lista ou como texto separado por vírgulas. Ela retira duplicatas e usa as dez linhas diretas quando o filtro é omitido. O resultado traz os totais de origem, termos contábeis, diferenças, valores por centro de custo e avisos. Uma linha sem configuração ativa ou sem base de cálculo pode trazer `blockedReason` na prévia. `writesEnabled: false` indica que a operação é de leitura.

## Confirmação e efeitos

A confirmação recalcula todas as linhas com os parâmetros disponíveis nessa chamada antes de iniciar a transação de gravação. Ela recusa linhas bloqueadas, totais divergentes, centros ausentes, resultados mensais duplicados para o mesmo centro e uma situação explícita já consolidada. Na mesma transação, cria ou atualiza os valores por centro de custo e grava a situação `CONSOLIDATED` com o usuário da confirmação. Uma falha na situação reverte também as gravações de valores.

Uma mudança no cadastro pode alterar a prévia imediatamente. Os valores confirmados só passam a refletir essa mudança após estorno e nova confirmação. [Configuração e efeito das exceções](../features/daily-result.md#efeito-na-apuração)

## Consulta e estorno

A consulta recebe `initialMonth`, `finalMonth` e `storeIds`, em lista ou CSV. Ela elimina lojas repetidas e devolve todos os meses do intervalo inclusivo, na ordem das lojas solicitadas. Para cada mês, a situação explícita prevalece. Na ausência de situação explícita, valores mensais legados indicam `CONSOLIDATED` por inferência. Sem ambos, a situação é `NOT_CONSOLIDATED`. Loja ausente recebe o rótulo `Loja <id>`.

O estorno exige loja existente e consolidação ativa explícita ou inferida. Registra `REVERSED`, data, responsável e observação opcional, preservando os valores mensais. Repetir o estorno retorna a situação existente e mantém data e observação. A próxima confirmação atualiza os valores dos centros novamente calculados e limpa os campos de estorno da competência. [Evidência de validação](../validation/2026-11-19-daily-result-consolidation.md)

## Escritas concorrentes

Confirmação, estorno e ajuste manual usam o mesmo bloqueio transacional do PostgreSQL por loja e competência UTC. Em `Read Committed`, cada operação consulta o estado persistido de que precisa depois de adquirir o bloqueio. O bloqueio termina com a transação.

- Uma confirmação que segue um ajuste manual usa a linha existente e grava os valores recalculados. A entrada de auditoria do ajuste mantém a referência para essa linha.
- Dois estornos da mesma consolidação preservam a data, o responsável e a observação do primeiro. Cada resposta conta as linhas presentes. Um estorno que segue uma reconsolidação lê a nova situação e preserva os valores do novo fechamento.
- Ao chegar à gravação, uma confirmação que encontra a competência já consolidada devolve o `400` que orienta estornar antes de confirmar novamente.

A chave mantém a compatibilidade com instâncias que já coordenavam os ajustes manuais. A coordenação de confirmação e estorno passa a valer nas instâncias atualizadas. O CRUD legado de `MonthlyResult` e a política de repetição após falha transacional seguem no plano. [Regressão](../validation/2026-11-24-daily-result-monthly-writes.md) · [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)
