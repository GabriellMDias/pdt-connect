# Fluxo de Caixa Real

Em **Financeiro → Fluxo de Caixa Real** (`/financeiro/fluxo-real`), selecione uma ou mais lojas ativas e clique em **Consultar**. O período padrão são os sete dias até hoje. O relatório mostra o caixa realizado por baixa e pagamento. **Fluxo Mensal** continua disponível para a visão mensal com projeções.

## Conferência na tela

1. Abra **Saldo inicial**. Compare a soma **Por banco** com a primeira coluna da Consulta de Fluxo de Caixa do VRMaster, na mesma data inicial. As demais colunas do VR incluem projeções. Selecione **Por conta e loja** para inspecionar as datas e a situação das conciliações.
2. Em **Recebimentos**, compare **Valor da baixa** com o **Valor Líquido Recebido** da Análise Recebimento do VRMaster. A coluna **Ajustes** reúne taxas, compensações e valores repassados ao caixa. **Valor recebido** é a diferença entre as duas primeiras colunas e compõe o fluxo em todas as visualizações.
3. A aba **Resumo Diário** abre com o gráfico oculto. Use **Mostrar gráfico** para ver a evolução do saldo. Clique no valor de **Fornecedores** ou **Adiantamentos** para abrir os pagamentos do dia com o filtro da coluna **Tipo** já aplicado. **Total pago** reúne os dois tipos. Os cartões de pagamentos e recebimentos abrem o período completo.
4. Nas abas **Pagamentos** e **Recebimentos**, filtre os dias pelo funil de **Data de pagamento** ou **Data de baixa**. Os atalhos do resumo e do gráfico já selecionam o dia nesse filtro. A seleção de datas permanece ao alternar entre pagamentos e recebimentos. Use **Limpar** no funil para voltar ao período completo.
5. Use os funis dos cabeçalhos para localizar um documento ou fornecedor. Em **Pagamentos**, limpe o filtro de **Tipo** para ver fornecedores e adiantamentos juntos. Em recebimentos, o funil da coluna **Origem** isola, por exemplo, **Caixa** de outras origens com tratamento **Via caixa**. Os totais ficam no rodapé. Expanda uma linha para ver os ajustes do recebimento ou a composição do pagamento, incluindo uso, inutilização e valor restante de cada adiantamento até a data final da consulta.
6. Nas tabelas de resumo, lançamentos e saldo inicial, arraste a borda direita do cabeçalho para ajustar a largura. Clique no título para ordenar em ordem crescente, decrescente ou original. Use o funil para buscar e selecionar valores de cada coluna. Os filtros de coluna se combinam entre si. O rodapé totaliza as linhas filtradas. No resumo, os saldos de abertura e fechamento do rodapé seguem a ordem cronológica e ficam em branco (—) se os dias filtrados forem descontínuos.
7. Exporte a visão selecionada em Excel ou PDF. Os arquivos respeitam os filtros, a ordenação da tabela e os totais do rodapé. A exportação de recebimentos inclui as três colunas de valores e discrimina os componentes dos ajustes. Os cartões e o gráfico continuam representando o período consultado. Alterar lojas ou datas requer nova consulta.

Para conferir as parcelas no VRMaster, use **Pagamento** como tipo de data, situação **Pago** e tipo **Todos**. A situação **Todos** pode trazer parcelas abertas com data de pagamento. Nos adiantamentos, compare a saída com a coluna **Valor**. **Valor Pago** indica consumo do adiantamento e pode incluir usos posteriores ao período.

O saldo final calculado cobre as fontes abaixo. Transferências, tarifas bancárias avulsas e outros movimentos fora delas podem gerar diferenças em relação ao extrato. O dia corrente ainda pode mudar. Para comparar duas consultas, confira o horário de leitura, as lojas e a data inicial.

## Apuração

| Medida | Critério |
| --- | --- |
| Saldo inicial | Para cada `bancoconta` com `fluxocaixa` habilitado na loja, usar a última `conciliacaobancaria` anterior à data inicial por banco, agência e conta. A abertura pode ser negativa. |
| Fornecedores | Parcelas pagas (`pagarfornecedorparcela`, situação 1) por `datapagamento` e loja do título `pagarfornecedor.id_loja`. O filtro de tipo **Todos** do VR inclui `tipoentrada.tipo` E, D e O. Somar valor e acréscimo e subtrair contratos, devoluções, cheques recebidos, verbas, adiantamentos utilizados e abatimentos. Cada relação é agregada separadamente. O cheque próprio conta na data de pagamento da parcela. |
| Adiantamentos | `pagaradiantamento.valor` finalizado (situação 1), pela loja e data de pagamento do adiantamento. O uso em parcela reduz a saída dessa parcela, mesmo quando o adiantamento foi pago antes do período. Compensações e inutilizações não geram novas saídas. |
| Total pago | Fornecedores líquidos mais adiantamentos. |
| Recebimentos | Valor da baixa do item menos os ajustes identificados abaixo, pela data da baixa. |
| Saldo operacional e saldo final | Subtrair o total pago dos recebimentos e somar o saldo operacional à abertura. O fechamento abre o dia seguinte, inclusive nos dias sem movimentos. O total usa a primeira abertura e o último fechamento. Uma nova consulta recalcula a abertura no VRMaster. |

Cada vínculo em `pagarfornecedorparcelaadiantamento` reduz o líquido da parcela paga, inclusive quando o adiantamento está pendente ou tem data posterior. A saída própria exige finalização e data de pagamento no período. O detalhe mostra o valor da compensação e oculta documentos sem finalização, sem data, posteriores ao fim da consulta ou de lojas fora da seleção.

A abertura inclui posições com conciliação em aberto e usa a parte conhecida quando faltar posição de alguma conta ou loja. A API mantém os avisos na resposta. A tela e as exportações omitem os avisos de saldo, de revisão de baixas e de dia em andamento. A tela informa erros de validação e falhas de consulta. Consulte **Saldo inicial** para conferir a quantidade de contas com saldo e a situação das conciliações. Sem nenhuma posição, os saldos ficam indisponíveis e os movimentos e a variação permanecem consultáveis. Um saldo registrado de zero é válido.

### Da Análise Recebimento à entrada em caixa

A referência é a baixa em `databaixa` dos itens de caixa, cheque, contrato, convênio, crédito rotativo, devolução, outras receitas, venda a prazo e verba. Usa-se a loja do título, exceto em contratos, cuja loja vem de `recebercontratoitem.id_loja`. Itens sem loja autorizada ficam de fora. Baixas parciais de títulos em aberto entram na própria data. Títulos cancelados ficam de fora e os renegociados pedem conferência.

Na definição consultada da **Análise Recebimento**, o trecho de contratos retorna loja nula sem aplicar o filtro de loja. As junções com recebíveis também podem repetir uma baixa e a consulta não exclui títulos cancelados explicitamente. O PDT respeita o escopo de lojas e conta cada item elegível uma vez. Confira essas condições se o valor da baixa divergir do relatório cadastrado.

- **Valor da baixa** soma valor, juros e multa e subtrai desconto. No crédito rotativo os juros são zero.
- **Via caixa** identifica a parte encaminhada a um recebível de caixa pelo vínculo do item. Essa parte entra pela baixa de caixa, mesmo que em outro dia. Vínculos repetidos com o mesmo destino contam uma vez.
- **Compensações** de cheque, contrato, devolução ou verba com parcela paga de tipo elegível reduzem a saída do fornecedor. A parte identificada por título e parcela é descontada da entrada.
- **Taxas** de caixa e de antecipação são subtraídas uma vez do valor da baixa.

Para vínculos compartilhados, fora da seleção ou sem valor individual confirmado, o relatório preserva a parte sem comprovação e a API identifica o item com `review`. Nessas linhas, a tela e os arquivos mostram os ajustes numéricos e omitem a descrição que contém o aviso. Se os ajustes excederem o líquido depois das taxas, as transferências e compensações desse item aguardam conferência. Verifique as referências antes de usar o saldo. Documentos vinculados de lojas fora da seleção não são exibidos.

### Conferência com a conciliação bancária

O saldo final calculado acumula os movimentos operacionais atribuídos às lojas selecionadas. A conciliação considera os créditos e débitos das contas bancárias. Uma loja pode liquidar títulos de outra, movimentar contas fora do fluxo ou receber transferências. Portanto, um crédito bancário pode já corresponder a uma entrada registrada em outra conta. Somá-lo diretamente aos recebimentos pode duplicar a entrada.

Para investigar uma diferença, use as mesmas lojas, período e contas habilitadas na abertura. Leia os dados em uma única transação de leitura e respeite as permissões de acesso.

1. Por banco, agência e conta, obtenha o último `conciliacaobancaria.saldo` anterior ao início e o último até o fim de cada dia, incluindo a própria data. Nos dias sem posição nova, carregue a última disponível. Confira a situação da conciliação e mantenha contas sem histórico separadas.
2. Valide a evolução de cada conta. A abertura mais `valorcredito` menos `valordebito` de `conciliacaobancarialancamento` deve resultar no saldo do dia. Agrupe por conciliação antes de comparar para evitar somar o saldo uma vez por lançamento.
3. Relacione as baixas, parcelas e adiantamentos ao lançamento por `id_conciliacaobancarialancamento`. Agrupe os itens ligados ao mesmo lançamento e compare valor e data. Confira separadamente itens sem vínculo, loja do título, loja da baixa, conta movimentada e diferenças entre pagamento, baixa e data contábil. Um item integralmente compensado pode ter valor de caixa zero.
4. Confira os pares de transferências por `id_conciliacaobancarialancamentotransferencia`. Quando os dois lados estão no conjunto de contas e no mesmo período, os valores se anulam. Se apenas um lado estiver no conjunto, considere o efeito desse lado na diferença. Separe ainda os lançamentos bancários sem correspondente entre os títulos consultados.
5. Por dia, a diferença entre a movimentação bancária líquida e o saldo operacional deve ser explicada pelos grupos anteriores. Partindo da mesma abertura, a soma dessas diferenças deve coincidir com o saldo bancário final menos o saldo calculado. A conferência preserva o cálculo operacional do relatório.

## Contrato e acesso

[OpenAPI](../references/api/fluxo-real.openapi.json) · [Controller](../references/api/FluxoRealController.md) · [Implementação](../../apps/api/src/financeiro/fluxo-real/fluxo-real.service.ts)

`GET /api/financeiro/fluxo-real` usa JWT e `fluxo-real:consultar`. A API exige a concessão ativa em todas as lojas solicitadas ou uma concessão global, respeitando o administrador do sistema. A instalação usa o catálogo de permissões do PDT. Após sua sincronização, conceda o acesso às lojas desejadas pelo cadastro de permissões. A permissão do Fluxo Mensal é independente. Não há mudança de schema.

- `storeIds` aceita inteiros positivos repetidos ou separados por vírgulas. A API remove duplicatas e valida as lojas ativas cadastradas antes da consulta ao ERP.
- `initialDate` e `finalDate` são datas civis em `AAAA-MM-DD`. O período inclui ambas as datas e aceita até 93 dias, limitado a hoje em `America/Sao_Paulo`. Esse limite contém o volume de detalhes retornados de uma só vez.
- A resposta reúne filtros, lojas, instante da consulta, posições de abertura, pagamentos, recebimentos, resumo diário, totais e avisos. Valores monetários são **centavos inteiros**. Abertura e fechamento indisponíveis usam `null`. A identificação de conta não contém agência ou número bancário.
- `daily` e `totals` somam apenas o valor recebido (`receipts[].net`). Cada item mantém o valor da baixa (`vrAmount`) e os componentes dos ajustes (`viaCash`, `offset` e `fees`) para conferência. `change` representa o saldo operacional.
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
