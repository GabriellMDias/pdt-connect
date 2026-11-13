# Resultado Diario: excecoes de contas do VRMaster

## Configuracao

Em `/configuracoes/cadastro/resultado-diario`, edite a linha do Connect e use
**Contas contabeis a desconsiderar no VRMaster**, abaixo dos vinculos DRE VRMaster.
O seletor existente do PDT permite buscar pelo codigo ou pela descricao das contas
dos DREs vinculados. A lista vazia considera todas as contas, como antes.

Para o caso de **RECEITAS COMERCIAIS**, mantenha o vinculo com
**OUTRAS RECEITAS OPERACIONAIS**, selecione **3435** e **3430** e salve. A regra vale
para todos os DREs vinculados a essa linha do Connect, inclusive os termos que
subtraem valores. Outra linha pode usar o mesmo DRE sem essas excecoes.

Ao simular/consolidar o mes, o Connect desconsidera os lancamentos dessas contas
antes de somar debitos, creditos e saldo e antes de distribuir os ajustes entre
centros de custo. A previa informa os codigos desconsiderados nos avisos. O detalhe
contabil usa a mesma regra. As consultas ao VRMaster sao somente de leitura.

Um mes ja consolidado continua com seus valores gravados. Para aplicar uma nova
regra a esse mes, estorne a consolidacao e consolide novamente. O detalhamento
contabil consulta os parametros atuais; por isso, refaca a consolidacao antes de
conferir um fechamento anterior com parametros alterados.

Se uma conta ou vinculo for removido do VRMaster, a excecao salva permanece visivel
por codigo e pode ser removida. Nao ha exclusao silenciosa das excecoes ao trocar
os DREs vinculados. Para voltar ao comportamento original, limpe o seletor e salve.
A acao **Restaurar seed padrao** substitui os parametros da linha, incluindo suas
excecoes personalizadas.

## Persistencia ao reiniciar ou trocar de servidor

A ordem e os demais parametros deste cadastro ficam na tabela
`DailyResultLineConfig` do banco PostgreSQL do Connect. Ao migrar a aplicacao,
o backup/restauracao precisa incluir essa tabela.

O Docker executa `prisma db seed` a cada inicializacao da API. O modulo
`daily-result-config` deve criar apenas as linhas padrao que ainda nao existem,
preservando integralmente as linhas ja cadastradas, inclusive ordem, vinculos,
excecoes, estilos e linhas desativadas. Isso tambem vale ao executar o seed
manualmente pelo terminal. Apenas a acao explicita **Restaurar seed padrao**
da tela substitui as configuracoes das linhas padrao existentes.

Antes desta correcao, o seed automatico sobrescrevia esses parametros a cada
execucao, mesmo com o banco restaurado corretamente. A correcao previne novas
sobrescritas; para recuperar uma ordem ja perdida, e necessario reconfigurar
as linhas ou recuperar a configuracao de um backup anterior ao seed.

## Contrato e alcance

As excecoes sao codigos de `contacontabilfiscal.id` salvos no JSON ja existente de
`DailyResultLineConfig.sourceConfig`, sem migracao de schema:

```json
{
  "sourceField": "recCom",
  "distributionStrategy": "PDT_RESULT_WITH_DIFFERENCE_APPORTIONMENT",
  "vrDreTerms": [{ "vrDreId": 6, "multiplier": 1 }],
  "vrExcludedAccountIds": [3435, 3430]
}
```

O ID 6 acima e ilustrativo; use o DRE correspondente no seu VRMaster. Os codigos
das contas precisam ser numeros inteiros positivos compativeis com PostgreSQL
`int`. O backend valida a lista ao salvar e ao consultar. A configuracao usa a
permissao existente `dre:configurar-dre`. O endpoint existente
`GET /api/dre/daily-result-config/vrmaster-dre-options` inclui `accounts` com os
codigos e descricoes de cada DRE, sem expor lancamentos no cadastro.

A consolidacao agrupa linhas com listas de excecoes iguais, reutilizando uma
consulta parametrizada por grupo. O filtro atua no SQL antes do `SUM`, preservando
a granularidade de arredondamento, os percentuais e as lojas de destino dos rateios.
As tres estrategias existentes de consolidacao e os vinculos legados continuam
utilizando o mesmo fluxo. As excecoes tambem valem para vinculos obtidos dos grupos
de conciliacao.

A regra ajusta a referencia contabil do VRMaster usada na consolidacao. As fontes
operacionais do resultado diario ainda nao consolidado mantem seus calculos
existentes; a lista nao e um filtro generico sobre notas, vendas ou lancamentos
manuais do Connect.

## Validacao local

```powershell
pnpm --filter "./apps/api" run test:dre
pnpm --filter "./apps/web" run test:resultado-diario
```

O teste SQL usa PostgreSQL isolado em memoria com dados sinteticos. Cobre contas
com e sem centro de custo, rateio entre lojas, mais de um DRE, operacoes de
soma/subtracao, excecoes diferentes para o mesmo DRE, as tres estrategias,
detalhamento, arredondamento e persistencia do resultado filtrado na confirmacao.
O teste de navegador exercita o formulario e o seletor reais com dados sinteticos,
incluindo busca, salvamento/reabertura e remocao das excecoes.
