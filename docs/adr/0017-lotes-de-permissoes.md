# ADR 0017 — Exigir intenção explícita e ordenar lotes de permissões por usuário e escopo

**Estado** Proposta

**Data** 2026-12-19

## Contexto

O PATCH parcial podia revogar uma concessão por omissão de `enable`. Os índices únicos impediam duplicatas, mas duas concessões concorrentes podiam resultar em conflito. Uma revogação também podia ler apenas parte dos códigos de um lote em andamento e deixar ativo um código que deveria remover.

## Decisão

Cada PATCH declara códigos distintos e uma decisão booleana. Concessão e revogação usam o mesmo lock transacional do PostgreSQL por usuário de destino e escopo global ou loja. O isolamento `ReadCommitted` permite que a operação seguinte veja a gravação confirmada após a espera. A API usa os índices existentes e verifica se uma inserção com conflitos atendeu ao lote inteiro.

GET e PATCH verificam a existência do usuário com `FOR KEY SHARE` e leem as concessões na mesma transação. O PATCH de escrita adquire primeiro o lock do escopo. A exclusão usa `FOR UPDATE` na conta antes de remover os vínculos. Essa ordem evita que uma edição retenha a conta enquanto espera por um vínculo que a exclusão já bloqueou. Escopos diferentes continuam compatíveis entre si.

## Consequências

Uma consulta que aguarda a exclusão confirmada retorna `404` com `permission_user_not_found`. O editor pode diferenciar uma conta removida de uma conta sem permissões mesmo quando recebe respostas fora de ordem. O mesmo vale para revogação e lote vazio.

Clientes que omitiam a decisão precisam enviá-la. O lock depende da participação de todos os escritores e termina com a transação. Cada PATCH cobre um escopo. Quando uma ação dispara vários pedidos, a [Web confere os resultados](../api/permissions.md#salvamento-e-recuperação-na-web) antes de permitir um reenvio. [Contrato e compatibilidade](../api/permissions.md#atualização-e-falhas) · [Provas de concorrência](../testing.md#permissões-de-usuário)
