# Jornada do fechamento mensal — 2026-11-19

Rodada sobre `dd02d76` na `main`, com Node 24.13.0 e pnpm 10.34.9. `pnpm test:journey:daily-result` exercita a página do Resultado Diário e os seus modais no Chromium com CSS PDT. O ensaio usa autenticação e autorização reais, PostgreSQL 16 descartável e SQL fiscal e contábil em uma base ERP sintética separada. [Contrato](../api/daily-result-consolidation.md) · [Como executar](../testing.md#consolidação-do-resultado-diário)

## Cenários

1. Um usuário com permissão de consulta entra com o provedor de autenticação do produto. A ação de consolidação fica indisponível.
2. O operador entra e lista uma loja e uma competência. A pendência fiscal aparece na tela e o PostgreSQL continua sem valores e sem consolidação.
3. Após completar a integração na fixture, a simulação exibe a prévia. Cancelar a confirmação preserva o banco. Confirmar grava os centros de custo e o ID do operador.
4. A página recarregada consulta a situação consolidada. O operador estorna pelo modal e uma nova recarga confirma `Estornado`. As linhas e os valores de `MonthlyResult` permanecem idênticos aos da confirmação.

## Validação local

| Verificação | Resultado |
| --- | --- |
| `pnpm test:journey:daily-result` | Pendência fiscal, cancelamento, confirmação, recargas e estorno aprovados |
| `pnpm test:journey:dictionary` | Importação, curadoria e atualização aprovadas com o host compartilhado |
| `pnpm --filter ./apps/api exec node --test test/daily-result-consolidation.http.cjs` | Cinco cenários HTTP e o agrupador aprovados com a fixture compartilhada |
| `pnpm --filter ./apps/api run test:dre` | 19 testes Jest e 12 de integração SQL aprovados |
| `pnpm --filter ./apps/web run test:resultado-diario` | Tabela e formulário aprovados na segunda execução |
| `pnpm validate:foundation` | Referências e links atuais, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:integration` | Perfil completo aprovado, com 24 testes OpenAPI, 254 HTTP e as duas jornadas Web com API real |

Na primeira execução da regressão Web, a asserção de limpeza do seletor recebeu a seleção anterior. A segunda execução completou o mesmo cenário. A causa da diferença ainda precisa ser identificada.

## Limites

O teste usa uma loja, uma competência e dois centros de custo. A URL fornece a seleção inicial. O shell de montagem e os valores da apuração operacional são sintéticos. O provedor real de autenticação, os controles da página e os modais recebem respostas da API real em loopback. O [contrato HTTP](2026-11-19-daily-result-consolidation.md) complementa a prova com rollback, reconsolidação e prioridades da situação mensal.
