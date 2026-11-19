# Detalhamento do Resultado Diário

`GET /api/dre/result-lines/:lineId/details` consulta uma linha do Resultado Diário. `GET /api/dre/result-lines/recBruta/details` é a rota fixa de receita bruta e usa a mesma regra. As duas devolvem `200` com os itens e seus totais, em modo somente leitura. [OpenAPI](../references/api/result-line-details.openapi.json) · [Uso na Web](../features/daily-result.md#efeito-na-apuração)

## Acesso e filtros

O guard exige JWT e a concessão ativa `dre:consultar`. As lojas vêm dos parâmetros da requisição. Credencial ausente ou inválida recebe `401`. Uma sessão sem a concessão recebe `403`.

`initialDate` e `finalDate` delimitam um período inclusivo. O serviço usa o trecho `YYYY-MM-DD` quando a data ISO inclui horário. Aceita os parâmetros `storeIds` e `costCenterIds` e os nomes legados `storeId` e `costCenterId`, em listas ou separados por vírgula. Para cada filtro, combina os valores dos dois nomes, retém inteiros positivos e elimina duplicatas. É necessário informar ao menos uma loja.

O detalhamento exige uma linha direta ativa, com campo de origem e detalhe habilitado. O serviço aceita `recBruta`, `devolucao`, `imposto`, `custo`, `embalagem`, `quebra`, `recCom`, `despesaPessoal`, `despesaPessoalRat` e `despesaOperacional`. Linha indisponível, data inválida ou período invertido recebe `400`. [Cadastro das linhas](daily-result-config.md)

## Fonte por loja e mês

Para as linhas comuns, o período é dividido por competência. A situação explícita da loja tem prioridade sobre a existência de valores mensais. Competência consolidada ou inferida lê os lançamentos atuais do VRMaster. Competência em aberto ou estornada usa o cálculo operacional do PDT. As três linhas de despesa suportadas usam o detalhe contábil em qualquer situação mensal. [Consolidação e estorno](daily-result-consolidation.md#consulta-e-estorno)

| Fonte do item | Detalhes |
| --- | --- |
| `CONSOLIDATED` | Lançamento do VRMaster, com conta, origem e dados de rateio. A loja de destino é a do rateio quando indicada. |
| `NOT_CONSOLIDATED` | Valor operacional agregado por centro de custo e trecho consultado. O item usa a data inicial do trecho. |

O SQL contábil aplica os vínculos DRE e as exclusões de contas da configuração corrente. Desconsidera lançamentos de origem `16`. O filtro por centro de custo conserva lançamentos sem centro vinculado. Um termo subtrativo troca débito e crédito e inverte o sinal do saldo. A resposta ordena por data, loja, centro, origem e descrição. Os valores e totais usam duas casas decimais.

O detalhe reflete a configuração corrente e pode mudar após uma edição de parâmetros. O recálculo do detalhe preserva os valores mensais já gravados. Falha na consulta do VRMaster retorna `500` e mantém a escolha da fonte. [Exceções de contas](../features/daily-result.md#exceções-de-contas-do-vrmaster) · [Evidência](../validation/2026-11-19-result-line-details.md)
