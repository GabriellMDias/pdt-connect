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

## O que permanece inativo

- Nenhuma tabela nova participa da execução do SPED.
- Nenhuma regra configurável é carregada do PostgreSQL.
- Nenhuma análise fixa foi substituída ou reescrita.
- `AnalisesDisponiveis` continua sendo a única fonte oficial e mantém a mesma ordem.
- Não há tela ou endpoint administrativo para regras.
- Não há seed de regras nesta etapa.
- `SpedRuleExecution` e `SpedRuleTestRun` ainda não recebem dados.

## Política de falhas preservada

Uma exceção em `analise.execute` continua sendo registrada e relançada, interrompendo o processamento como antes. Não foi adotada continuação automática porque isso mudaria a semântica oficial do arquivo.

Falhas isoladas ao persistir um `AnalysisResult` continuam sem interromper o arquivo, preservando o comportamento existente, mas agora são registradas com código da análise e stack apenas no backend.

## Próximos passos sugeridos

1. Criar testes de caracterização por regra fixa.
2. Definir schema validável para `SpedRuleVersion.definition` e `resultDefinition`.
3. Implementar compilador limitado para regras `ITEM_PREDICATE`.
4. Criar seed das regras simples em modo inativo.
5. Executar regras configuráveis em shadow mode e comparar com as fixas.
6. Só depois criar endpoints e tela administrativa com auditoria e aprovação.

O banco VRMaster não participa desta estrutura e não deve ser alterado nas próximas etapas.
