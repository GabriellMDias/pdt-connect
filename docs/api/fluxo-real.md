# Fluxo de Caixa Real

Em **Financeiro → Fluxo de Caixa Real** (`/financeiro/fluxo-real`), selecione uma ou mais lojas ativas e clique em **Consultar**. O período padrão são os sete dias até hoje. O relatório mostra o caixa realizado por baixa e pagamento. **Fluxo Mensal** continua disponível para a visão mensal com projeções.

## Conferência na tela

1. Abra **Saldo inicial**. Confira as lojas, bancos, datas das posições e situação das conciliações com a Consulta de Fluxo de Caixa do VRMaster.
2. Em **Resumo diário**, acompanhe a evolução do saldo. Selecione um dia para abrir seus lançamentos. Os cartões de recebimentos e pagamentos levam ao período completo.
3. Em **Lançamentos**, escolha um dia ou todo o período. A busca aceita documento, fornecedor, origem, loja, forma e tratamento. Expanda uma linha para inspecionar a composição. **Só adiantamentos** mostra o uso, a inutilização e o restante até a data final da consulta.
4. Exporte a visão selecionada em Excel ou PDF. O total do detalhe considera a seleção de dia e a busca. A linha de total inclui as lojas, o horário de consulta e os avisos. Os cartões continuam representando o período consultado. Alterar lojas ou datas requer nova consulta.

O saldo final calculado cobre as fontes abaixo. Transferências, tarifas bancárias avulsas e outros movimentos fora delas podem gerar diferenças em relação ao extrato. O dia corrente ainda pode mudar. Para comparar duas consultas, confira o horário de leitura, as lojas e a data inicial.

## Apuração

| Medida | Critério |
| --- | --- |
| Saldo inicial | Para cada `bancoconta` com `fluxocaixa` habilitado na loja, usar a última `conciliacaobancaria` anterior à data inicial por banco, agência e conta. A abertura pode ser negativa. |
| Fornecedores | Parcelas pagas (`pagarfornecedorparcela`, situação 1) por `datapagamento` e loja do título `pagarfornecedor.id_loja`. Somar valor e acréscimo e subtrair contratos, devoluções, cheques recebidos, verbas, adiantamentos utilizados e abatimentos. Cada relação é agregada separadamente. O cheque próprio conta na data de pagamento da parcela. |
| Adiantamentos | `pagaradiantamento.valor` finalizado (situação 1), pela loja e data de pagamento do adiantamento. O uso em parcela reduz a saída dessa parcela, mesmo quando o adiantamento foi pago antes do período. Compensações e inutilizações não geram novas saídas. |
| Total pago | Fornecedores líquidos mais adiantamentos. |
| Recebimentos | Líquido do VR por data de baixa do item, descontados os ajustes rastreados abaixo. |
| Variação e saldo final | Subtrair o total pago dos recebimentos e somar a variação ao saldo inicial. O fechamento abre o dia seguinte, inclusive nos dias sem movimentos. O total usa a primeira abertura e o último fechamento. Uma nova consulta recalcula a abertura no VRMaster. |

Quando o adiantamento finalizado tem data posterior à parcela, o vínculo reduz o líquido da parcela na data dela e a saída do adiantamento ocorre na própria data de pagamento. O detalhe oculta referências posteriores ao fim da consulta e identifica o valor da compensação. Adiantamentos sem finalização ou sem data de pagamento ficam fora da apuração.

Se uma conciliação ainda estiver aberta, a posição entra com alerta de **saldo provisório**. Se faltar posição de alguma conta ou loja, a abertura usa a parte conhecida e gera alerta de **saldo parcial**. Sem nenhuma posição, os saldos ficam indisponíveis e os movimentos e a variação permanecem consultáveis. Um saldo registrado de zero é válido.

### Da Análise Recebimento à entrada em caixa

A referência é a baixa em `databaixa` dos itens de caixa, cheque, contrato, convênio, crédito rotativo, devolução, outras receitas, venda a prazo e verba. Usa-se a loja do título, exceto em contratos, cuja loja vem de `recebercontratoitem.id_loja`. Itens sem loja autorizada ficam de fora. Baixas parciais de títulos em aberto entram na própria data. Títulos cancelados ficam de fora e os renegociados pedem conferência.

- **Líquido VR** soma valor, juros e multa e subtrai desconto. No crédito rotativo os juros são zero.
- **Via caixa** identifica a parte encaminhada a um recebível de caixa pelo vínculo do item. Essa parte entra pela baixa de caixa, mesmo que em outro dia. Vínculos repetidos com o mesmo destino contam uma vez.
- **Compensações** de cheque, contrato, devolução ou verba com parcela paga reduzem a saída do fornecedor. A parte identificada por título e parcela é descontada da entrada.
- **Taxas** de caixa e de antecipação são subtraídas uma vez do líquido VR.

Para vínculos compartilhados, fora da seleção ou sem valor individual confirmado, o relatório preserva a parte sem comprovação e sinaliza **Conferir**. Se os ajustes excederem o líquido depois das taxas, as transferências e compensações desse item aguardam conferência. Verifique as referências antes de usar o saldo. Documentos vinculados de lojas fora da seleção não são exibidos.

## Contrato e acesso

[OpenAPI](../references/api/fluxo-real.openapi.json) · [Controller](../references/api/FluxoRealController.md) · [Implementação](../../apps/api/src/financeiro/fluxo-real/fluxo-real.service.ts)

`GET /api/financeiro/fluxo-real` usa JWT e `fluxo-real:consultar`. A API exige a concessão ativa em todas as lojas solicitadas ou uma concessão global, respeitando o administrador do sistema. A instalação usa o catálogo de permissões do PDT. Após sua sincronização, conceda o acesso às lojas desejadas pelo cadastro de permissões. A permissão do Fluxo Mensal é independente. Não há mudança de schema.

- `storeIds` aceita inteiros positivos repetidos ou separados por vírgulas. A API remove duplicatas e valida as lojas ativas cadastradas antes da consulta ao ERP.
- `initialDate` e `finalDate` são datas civis em `AAAA-MM-DD`. O período inclui ambas as datas e aceita até 93 dias, limitado a hoje em `America/Sao_Paulo`. Esse limite contém o volume de detalhes retornados de uma só vez.
- A resposta reúne filtros, lojas, instante da consulta, posições de abertura, pagamentos, recebimentos, resumo diário, totais e avisos. Valores monetários são **centavos inteiros**. Abertura e fechamento indisponíveis usam `null`. A identificação de conta não contém agência ou número bancário.
- As leituras usam uma transação `REPEATABLE READ, READ ONLY` com limite de 30 segundos por instrução no VRMaster. O cliente usa a mesma resposta para resumo, detalhes e exportações. A resposta envia `Cache-Control: private, no-store`.
- Filtros inválidos retornam 400, sessão inválida 401, acesso insuficiente 403 e falha da consulta 500. Uma falha de integração interrompe a apuração inteira.

## Validação local

Os testes de integração usam Docker, PostgreSQL 16 descartável para PDT e VRMaster e dados sintéticos. A jornada usa Chrome ou Chromium via Puppeteer, com a moldura de navegação isolada e a página, autenticação, cliente e API reais.

```sh
pnpm test:api --runInBand fluxo-real
pnpm --filter ./apps/web run test:fluxo-real
node --test apps/api/test/fluxo-real-openapi.test.cjs apps/api/test/fluxo-real.http.cjs
pnpm test:journey:fluxo-real
```

Na homologação, compare com o VRMaster nas mesmas lojas e horário. Confira em especial uma conciliação em aberto, uma parcela paga com adiantamento anterior, um cheque, uma baixa parcial, um contrato e um recebível de caixa liquidado em outro dia. Se a loja da baixa do fornecedor diferir da loja do título, confira a atribuição pelo título. Compare os totais de cada detalhe e da exportação com o resumo correspondente.
