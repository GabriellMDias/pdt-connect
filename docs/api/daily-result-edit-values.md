# Ajustes manuais do Resultado Diário

As duas operações atuam em `/api/dre/daily-result-edit-values`, exigem JWT e trabalham com uma loja e uma competência no PostgreSQL do PDT. Aceitam `YYYY-MM` ou `YYYY-MM-DD` e devolvem o mês normalizado como `YYYY-MM-01`. A loja precisa existir. [OpenAPI](../references/api/daily-result-edit-values.openapi.json) · [Uso na Web](../features/daily-result.md#ajustes-manuais)

| Método | Concessão da API | Resultado |
| --- | --- | --- |
| `GET` | `dre:consultar` | `200` com matriz por centro de custo e total |
| `PUT` | `dre:consolidar` | `200` com as alterações aplicadas, quantidades de linhas e itens ignorados |

O guard verifica uma concessão ativa pelo código. A loja é selecionada pela requisição. A Web usa `dre:editar-valores` para mostrar a ação **Editar valores**. Um usuário com apenas essa concessão recebe `403` ao tentar salvar na API. JWT ausente ou inválido recebe `401`.

## Leitura da matriz

O GET recebe `month` e `storeId`. Retorna as configurações de linha ativas por ordem e ID, com as marcações de visibilidade. Inclui todos os centros de custo cadastrados, inclusive os inativos e os que têm situação nula. `directValues` contém as colunas diretas de `MonthlyResult`. `values` e `cells` são mapas pela chave de configuração da linha.

Linhas visíveis do tipo `DIRECT_FIELD` com origem suportada fornecem as células editáveis. Somas, participações e o total permanecem em leitura. Centros sem registro começam com zero e podem receber ajustes. Centros com registros duplicados na mesma loja e competência exibem os valores somados, marcam a duplicidade e bloqueiam edição. Nessas duas situações, `monthlyResultId` é nulo.

## Gravação e auditoria

O PUT exige `month`, `storeId` e um lote de `changes`. Cada item informa `costCenterId`, um valor numérico e o `lineId` configurado ou o `field` direto editável. Quando ambos são reconhecidos, precisam apontar para o mesmo campo. O lote recebe `400` se repetir um par centro e campo, apontar para um centro inexistente ou tentar alterar uma linha não editável.

Mudanças são agrupadas por centro. Com uma linha mensal existente, o serviço grava apenas os campos alterados. Com registro ausente, cria a linha no primeiro dia do mês e inicia os demais campos em zero. Valor igual ao anterior é ignorado, com tolerância inferior a `1e-9`. Um ajuste somente de zeros em um centro sem registro fica em `skippedChanges` e deixa o banco sem linha nova.

A gravação e a auditoria usam a mesma transação. A trilha tem uma entrada por campo alterado, com valor anterior, novo valor e autor. O valor anterior é nulo quando a linha foi criada. A repetição sequencial do mesmo lote não gera novas entradas. Uma duplicidade detectada durante o lote ou uma falha na auditoria reverte os valores e as entradas já gravadas naquela transação. [Tabela de valores](../references/database/finance.md#publicmonthlyresult) · [Tabela de auditoria](../references/database/finance.md#publicmonthlyresultmanualeditlog)

PUTs para a mesma loja e competência passam pelo mesmo bloqueio transacional do PostgreSQL antes de ler as linhas mensais. Depois que a primeira transação termina, a segunda lê os valores já confirmados. Se repetir um valor, o item conta em `skippedChanges`. Se alterar o campo, a auditoria usa o valor confirmado como `previousValue`. A chave usa a competência normalizada, por isso `2026-10` e `2026-10-31` concorrem entre si. Outras lojas e competências usam chaves próprias. A coordenação se aplica às chamadas de ajuste manual. [Regressão de concorrência](../validation/2026-11-19-daily-result-edit-concurrency.md)

## Efeito na situação mensal

O ajuste pode salvar valores em competência explicitamente consolidada e preserva o registro de situação. O recibo marca `affectedConsolidationInference` quando cria ao menos uma linha mensal. Na ausência de situação explícita, essa linha pode fazer a consulta de situação devolver **Consolidado** por inferência. [Contrato de consolidação](daily-result-consolidation.md#consulta-e-estorno) · [Evidência](../validation/2026-11-19-daily-result-edit-values.md)
