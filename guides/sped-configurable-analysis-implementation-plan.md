# Base Técnica para Análises SPED Configuráveis

## Escopo desta etapa

Esta etapa prepara contratos, observabilidade e persistência futura sem substituir as análises fixas atuais.

Foram adicionados:

- contrato TypeScript explícito para definição, campos, payload, resumo, origem, tipo, severidade e status de execução;
- adaptação do catálogo `AnalisesDisponiveis` para identificar as 27 regras atuais como `FIXED_CODE`;
- classificação das regras atuais em predicado por item, predicado com lookup, reconciliação agregada e projeção de relatório;
- logs de duração, sucesso e falha por análise;
- log explícito para falha de persistência de `AnalysisResult`, antes silenciosa;
- estrutura Prisma passiva para identidade, versões, exceções, auditoria, execução e dry-run.

## Models adicionados

- `SpedRule`: identidade estável, origem, tipo, severidade, ativação e ordem futura.
- `SpedRuleVersion`: definição e resultado em JSON, versão, checksum e publicação.
- `SpedRuleException`: exceções associadas a uma versão.
- `SpedRuleAuditLog`: histórico de alterações e publicação.
- `SpedRuleExecution`: vínculo futuro entre regra, versão, arquivo e resultado.
- `SpedRuleTestRun`: execução futura de uma versão em modo dry-run.

Também foram adicionados enums para origem, tipo, severidade, status de versão, ação de auditoria e status de execução.

Migration:

`apps/api/prisma/migrations/20260618171013_add_sped_configurable_analysis_foundation/migration.sql`

Migration adicional para detalhes de shadow mode:

`apps/api/prisma/migrations/20260618184500_add_sped_rule_shadow_execution_details/migration.sql`

## O que permanece inativo

- Nenhuma análise fixa foi substituída ou reescrita.
- `AnalisesDisponiveis` continua sendo a única fonte oficial do resultado exibido ao usuário e mantém a mesma ordem.
- Não há tela administrativa para regras.
- Nenhuma regra configurável cria `AnalysisResult` oficial duplicado.
- `SpedRuleTestRun` ainda não recebe dados.

## Shadow mode ITEM_PREDICATE

Foi adicionado o primeiro executor configurável limitado ao tipo `ITEM_PREDICATE`, somente para as 11 regras simples de C170 mapeadas no relatório. A DSL aceita apenas campos whitelistados de C170 para condição: `C170.CFOP`, `C170.CST_ICMS` e `C170.VL_ICMS`.

Operadores permitidos nesta etapa: `EQ`, `NEQ`, `IN`, `NOT_IN`, `GT`, `GTE`, `LT`, `LTE` e `IS_ZERO`. Não há SQL dinâmico, regex, eval, JavaScript livre ou operador `ENDS_WITH`.

As regras configuráveis são cadastradas por seed como `CONFIGURABLE`, `ITEM_PREDICATE`, versão 1 publicada e ativas apenas para shadow mode. Durante o processamento SPED, elas são executadas depois das análises fixas. O serviço compara a quantidade e uma amostra do conteúdo contra a análise fixa equivalente e persiste o resumo em `SpedRuleExecution` com `mode = SHADOW`.

O resultado oficial continua vindo dos `AnalysisResult` gerados pelas regras fixas atuais.

## Política de falhas preservada

Uma exceção em `analise.execute` continua sendo registrada e relançada, interrompendo o processamento como antes. Não foi adotada continuação automática porque isso mudaria a semântica oficial do arquivo.

Falhas isoladas ao persistir um `AnalysisResult` continuam sem interromper o arquivo, preservando o comportamento existente, mas agora são registradas com código da análise e stack apenas no backend.

## Próximos passos sugeridos

1. Criar testes de caracterização por regra fixa.
2. Expandir testes de caracterização com arquivos SPED reais/sintéticos para as 11 regras em shadow mode.
3. Criar endpoints administrativos somente leitura para auditar divergências de shadow.
4. Evoluir a tela administrativa para ativar/desativar regras e editar exceções com auditoria.
5. Comparar em lote resultados fixos x configuráveis antes de qualquer troca de fonte oficial.
6. Só depois avaliar substituição gradual de regras simples, mantendo rollback por versão.

O banco VRMaster não participa desta estrutura e não deve ser alterado nas próximas etapas.

## APIs administrativas iniciais

Foram adicionadas APIs backend para consultar e governar regras SPED configuraveis sem alterar a fonte oficial do relatorio:

- `GET /api/analysis/sped/rules`
- `GET /api/analysis/sped/rules/:id`
- `POST /api/analysis/sped/rules/:id/draft`
- `POST /api/analysis/sped/rules/:id/publish`
- `POST /api/analysis/sped/rules/:id/rollback`
- `PATCH /api/analysis/sped/rules/:id/active`
- `GET /api/analysis/sped/rules/:id/versions`
- `GET /api/analysis/sped/rules/:id/audit`

As rotas usam JWT, `PermissionsGuard` e as permissoes `sped:consultarRegras` e `sped:editarRegras`. A edicao cria uma nova `SpedRuleVersion` em status `DRAFT`; a publicacao revalida a DSL, atualiza `currentVersionId` e registra auditoria. Rollback apenas aponta para outra versao `PUBLISHED`, sem apagar historico. Ativar/desativar afeta somente a execucao configuravel em shadow mode.

Nesta etapa, a API aceita somente regras `CONFIGURABLE` do tipo `ITEM_PREDICATE`. A criacao de draft permite alterar a mensagem e o grupo de condicoes da DSL limitada, sempre reaproveitando o `resultDefinition` existente e sincronizando o campo de saida `erro` com a nova mensagem.

Excecoes simples ainda nao sao executadas nem editadas por API. O modelo `SpedRuleException` permanece reservado para uma etapa seguinte, porque aplicar excecoes sem teste visual/dry-run aumentaria o risco de divergencia silenciosa.

Mesmo com estas APIs, o resultado oficial do upload SPED continua vindo das regras fixas em `AnalisesDisponiveis`. As regras configuraveis seguem restritas ao shadow mode.
