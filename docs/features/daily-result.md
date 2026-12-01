# Resultado Diário

## Exceções de contas do VRMaster

Em `/configuracoes/cadastro/resultado-diario`, edite uma linha de **Campo Direto**. Em **Contas contábeis a desconsiderar no VRMaster**, abaixo dos vínculos DRE VRMaster, busque por código ou descrição das contas dos DREs vinculados. Deixe a lista vazia para considerar todas as contas.

Para o caso de **RECEITAS COMERCIAIS**, mantenha o vínculo com **OUTRAS RECEITAS OPERACIONAIS**, selecione as contas **3435** e **3430** e salve. A regra vale para todos os DREs vinculados a essa linha do Connect, inclusive termos com subtração e vínculos dos grupos de conciliação. Cada linha tem sua própria lista de exceções. Se uma conta ou vínculo sair do VRMaster, a configuração salva continua visível por código. Para retirar uma exceção, limpe a seleção e salve.

A configuração fica em `DailyResultLineConfig.sourceConfig`. O exemplo usa um ID ilustrativo para o DRE correspondente no VRMaster.

```json
{
  "sourceField": "recCom",
  "distributionStrategy": "PDT_RESULT_WITH_DIFFERENCE_APPORTIONMENT",
  "vrDreTerms": [{ "vrDreId": 6, "multiplier": 1 }],
  "vrExcludedAccountIds": [3435, 3430]
}
```

## Efeito na apuração

Ao simular ou consolidar o mês, o Connect exclui as contas no SQL antes de somar débitos, créditos e saldo e antes de distribuir ajustes. Linhas com a mesma lista de exceções compartilham a consulta parametrizada. As três estratégias de consolidação mantêm suas regras de rateio, arredondamento e destino por loja. A prévia informa os códigos excluídos nos avisos e o detalhe contábil aplica a mesma regra. Os cálculos operacionais do Resultado Diário ainda não consolidado, como notas e vendas, conservam suas próprias fontes e filtros.

Um mês já consolidado conserva os valores gravados. Para aplicar uma regra nova a esse mês, estorne e consolide novamente. Como o detalhe contábil lê os parâmetros atuais, reconsolide antes de conferir um fechamento anterior com regras alteradas. [Consolidação e estorno](../api/daily-result-consolidation.md) · [Detalhamento](../api/result-line-details.md)

A consulta da tela combina valores gravados e apuração operacional por loja e competência. Para conferir a origem dos totais e o efeito de um intervalo parcial, consulte as regras da [API de apuração](../api/dre-results.md).

## Persistência e restauração

Ordem, estilos, visibilidade, vínculos e exceções são gravados na tabela `DailyResultLineConfig`. Ao trocar de servidor, inclua essa tabela no backup. O Docker executa `prisma db seed` na inicialização da API. O seed atual preserva esses ajustes, inclusive em linhas desativadas, e repõe somente as chaves padrão ausentes.

Na tela, **Restaurar seed padrão** substitui os parâmetros das linhas padrão, inclusive suas exceções personalizadas. Para recuperar uma configuração já sobrescrita pelo seed antigo, reconfigure as linhas ou recupere os parâmetros de um backup anterior. [Contrato de configuração](../api/daily-result-config.md#inicialização-e-restauração-explícita)

## Ajustes manuais

Na tela **Resultado Diário**, abra **Ações** e selecione **Editar valores**. Escolha uma loja e uma competência antes de consultar a matriz. Os ajustes atuam em campos diretos por centro de custo. As células calculadas e o total ficam em leitura. O salvamento registra a trilha de alterações. A criação de um resultado mensal pode influenciar a situação exibida para a competência. [Permissões e efeitos da edição](../api/daily-result-edit-values.md)

## Validação local

```powershell
pnpm --filter "./apps/api" run test:dre
pnpm --filter "./apps/web" run test:resultado-diario
pnpm test:journey:daily-result
```

O ensaio SQL de apuração usa PostgreSQL em memória e dados sintéticos. Cobre exceções, rateio, soma e subtração de DREs, as três estratégias, detalhamento e gravação do resultado. O teste de navegador da feature usa o formulário, o seletor e a tabela com dados sintéticos. A jornada de fechamento liga a página à API e ao PostgreSQL descartável. [Cadastro](../testing.md#cadastro-do-resultado-diário) · [Consolidação](../testing.md#consolidação-do-resultado-diário)
