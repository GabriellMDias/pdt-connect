# Vendas detalhadas por Centro de Custo

Cadastro pelo `DashboardService`, sem página React dedicada, migração ou scheduler. Fonte da TABLE: **VRMASTER**. Launcher em **Administrativo**, com permissão dinâmica própria (`controlAccess=true`); nenhum grant de usuário é criado pelo script.

## Configuração

- Único nível Principal e única TABLE, largura 12/12. Runtime usa a área disponível.
- CONTINUOUS: blocos de 100, cache de 8 blocos, overscan 6, altura de linha 40.
- Período obrigatório e inclusivo (limite superior exclusivo no dia seguinte).
- Loja: MultiSelect obrigatório; SQL VALUE/LABEL no PDT_CONNECT, usando `Store.activeStatus=true` e `storeName`, tal como o seletor de referência.
- Centro de Custo: MultiSelect opcional; SQL VALUE/LABEL no PDT_CONNECT, usando `CostCenter.activeStatus=true`, mais ID 0 para Sem Centro de Custo. Seleção vazia não restringe centro de custo, como a tela original.
- SQL de Loja declara `valueSemantic: STORE_ID`: opções são restringidas aos grants da permissão do Dashboard e valores forjados são rejeitados na execução. Admin id=0 mantém bypass. O editor preserva e permite configurar essa semântica explicitamente; não se infere segurança de SQL arbitrária.
- 22 Fields, com labels solicitados; `id` e `id_tipoembalagem` ocultos apenas visualmente. Margens são valores em pontos percentuais já calculados pela SQL, não recebem formatador que multiplique por 100.

## SQL e ordenação

A SQL em `apps/api/scripts/dashboard-vendas-detalhadas.sql` usa binds `:periodo_start`, `:periodo_end`, `:lojas::int[]`, `:centros_custo::int[]`; o centro de custo segue `mercadologico.nivel=1` e `COALESCE(cc.id,0)`.

Expressões tributárias repetidas foram fatoradas em CTEs, mantendo os cálculos fornecidos. Foi acrescentado `NULLIF` no denominador ajustado da margem sobre custo: quando esse denominador for zero, retorna NULL em vez de abortar todo o Dashboard. Não foram adicionadas as outras junções/restrições de quantidade da consulta da tela diária, pois mudariam a consulta solicitada.

A SQL mantém `ORDER BY data, produto, id`. O modo incremental atual do Builder exige um único campo estável: foi configurado `id`, usado como ordenação externa inicial e desempate para sorts escolhidos no cabeçalho. Portanto a ordem inicial efetiva é por ID, não pela dupla data/produto. Evita-se `row_number()` sobre todo o resultado apenas para criar uma chave de paginação.

## Provisionamento

Após build API, executar a partir de `apps/api`:

```powershell
node scripts/register-sales-dashboard.cjs
node scripts/register-sales-dashboard.cjs --apply
```

Sem `--apply`, somente valida opções/Fields com os adapters read-only. Com `--apply`, cria, salva, publica e cria Launcher pelos serviços de domínio; verifica o primeiro bloco PUBLISHED. Usa a configuração de conexão existente sem imprimir credenciais e não inicia AppModule/jobs. Se a chave já existe, apenas informa o cadastro: não sobrescreve edições nem duplica Dashboards. Em caso de interrupção após criação, revisar o cadastro existente antes de retomar.

A alteração de semântica das opções precisa estar carregada pela API (reiniciar caso ela não esteja em watch). Não usar uma API antiga ao conceder permissões parciais por loja. Não é necessária migration.

## Cadastro e validação realizados

- Dashboard: `1f93e9f1-dd2c-437f-a023-4f384f44aa24`.
- Versão PUBLISHED: `11fcd036-e728-4cae-8982-168909c4d351`.
- Launcher: `/dashboards/run/eef96c69-ab5d-45f5-b7e5-accec0df20b0`.
- Teste real de janeiro/2026 com lojas ativas: primeiro e segundo blocos com 100 linhas, `hasMore=true` e zero IDs sobrepostos; aproximadamente 1,45 s e 1,34 s no ambiente configurado. Nenhum dataset completo foi carregado.
- 19 testes API de Parameters/SQL e 31 Web aprovados; builds API/Web e lint direcionado aprovados. Warning preexistente de bundle Web grande permanece.
- `node scripts/register-sales-dashboard.cjs --verify` revalida os dois primeiros blocos do cadastro existente, sem sobrescrevê-lo.
