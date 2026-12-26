# Apuração do Resultado Diário

A tela do Resultado Diário consulta `/api/dre/unified`. As três consultas devolvem uma lista de centros com `costCenterId` e `data`. Os dez campos do resultado são números com o sinal da origem. Uma seleção sem valores pode resultar em `[]`. A ordem dos centros pode variar. [OpenAPI gerado](../references/api/dre-results.openapi.json) · [Controller](../../apps/api/src/adm/dre/dre.controller.ts)

| Consulta | Origem dos valores |
| --- | --- |
| `GET /api/dre/unified` | Escolhe a fonte por loja e competência e soma os recortes por centro de custo. A situação explícita prevalece. `CONSOLIDATED` usa o PDT e `REVERSED` usa a apuração operacional. Sem situação explícita, a existência de `MonthlyResult` no mês determina se a consulta usa os valores gravados. A decisão vale também para meses parciais, com os dias gravados limitados ao recorte solicitado. |
| `GET /api/dre/not-consolidated-dre` | Apura vendas, devoluções, embalagens, perdas e consumo e receitas comerciais em consultas ao VRMaster. Inclui as estimativas aplicáveis a partir dos valores do PDT. |
| `GET /api/dre/consolidated-dre` | Soma `MonthlyResult` pelos filtros e pelas datas gravadas, independentemente da situação do fechamento. Pode incluir valores preservados após estorno. |

## Filtros e acesso

As rotas exigem JWT e `dre:consultar`. Informe `storeId`, `initialDate` e `finalDate`; `costCenterId` é opcional. Use datas `YYYY-MM-DD` para indicar as duas extremidades inclusivas. Os filtros de IDs aceitam chaves repetidas (`storeId=1&storeId=2`) ou um valor separado por vírgulas (`storeId=1,2`). As consultas usam os IDs de loja recebidos como filtros. [Controller](../../apps/api/src/adm/dre/dre.controller.ts) · [DTO de apuração](../../apps/api/src/adm/dre/dto/get-not-consolidated-dre.dto.ts)

## Cálculo operacional

- Vendas compõem receita bruta, impostos e custo. Devoluções, embalagens, perdas e consumo e receitas comerciais vêm das consultas próprias, com os critérios fiscais e os parâmetros de perdas aplicáveis.
- A [provisão de Secos](#provisão-de-secos) incide sobre as vendas do centro `10` antes do rateio.
- Antes do último dia do mês final, a embalagem usa, para os centros com histórico, a última data gravada em `MonthlyResult` das lojas solicitadas que seja anterior ao primeiro dia desse mês às `00:00 UTC`. A estimativa substitui o valor desses centros e aplica a proporção de dias do recorte no mês final com sinal de custo. Ao incluir o último dia, usa os lançamentos do VRMaster.
- As despesas de pessoal, RAT e operacionais usam a última data de resultado consolidada de cada loja antes do mês final. A projeção considera a fração do mês até `finalDate` e ignora resultados de competências explicitamente estornadas.
- A apuração redistribui o centro `0` pelos centros com valores, ponderando pela receita bruta não negativa. Com peso total zero, divide igualmente. Quando só o centro `0` tem valores, preserva essa linha. O filtro de centros é aplicado depois da redistribuição.

Essas consultas são de leitura. Uma falha no ERP impede a apuração operacional e aparece como `500` nas consultas que dependem dela. A leitura direta de `MonthlyResult` e a consulta unificada inteiramente consolidada continuam disponíveis com o banco do PDT. [Serviço](../../apps/api/src/adm/dre/dre.service.ts) · [Consolidação e estorno](daily-result-consolidation.md) · [Detalhe por linha](result-line-details.md)

### Provisão de Secos

Quando há uma linha de perdas, quebras e consumo de Secos e vendas diferentes de zero, a apuração subtrai das perdas o valor das vendas multiplicado pela taxa de [`dre.prov_perda_secos`](parameters.md#percentual-de-secos). Com R$ 300 de vendas e saldo de −R$ 9, o percentual de 2,5% resulta em −R$ 16,50 antes de redistribuir o centro `0`. Sem vendas, o cálculo preserva as perdas e dispensa a leitura do parâmetro. Sem linha de perdas, a apuração não cria uma provisão.

Se o percentual histórico for inválido quando necessário, ou se a quebra deixar de ser finita, a consulta operacional falha com `500` sem expor o texto configurado. Isso também interrompe a consulta unificada que depende desse recorte. Confira o percentual antes de repetir a consulta, o detalhamento operacional ou a simulação do fechamento. A leitura de períodos inteiramente consolidados permanece disponível. Nenhum valor mensal gravado é recalculado automaticamente.

## Validação local

```powershell
pnpm --filter ./apps/api exec node --test test/dre-results-openapi.test.cjs test/dre-results.http.cjs
```

O ensaio usa Prisma e SQL operacional reais em dois bancos descartáveis. Roda no fuso `America/Sao_Paulo` do Compose e confere a projeção de embalagem também em `UTC`. [Cobertura HTTP](../testing.md#apuração-do-resultado-diário) · [Regressão de fuso](../validation/2026-11-19-dre-packaging-timezone.md)
