# ADR 0016 — Preservar o vínculo dos parâmetros por loja

**Estado** Proposta

**Data** 2026-12-19

## Contexto

O valor de um parâmetro usa uma referência numérica à loja e uma chave textual única por definição. A exclusão deixava a chave com o código antigo e a referência nula. A renumeração atualizava somente a referência. Reutilizar o código podia fazer outra loja receber ou sobrescrever o valor anterior.

## Decisão

Aplicar `ON DELETE RESTRICT` e preservar `ON UPDATE CASCADE`. Na atualização da referência, um gatilho do PostgreSQL move a chave coerente na mesma operação. A unicidade impede sobrescrever uma chave de destino. A proteção vale também para operações fora da API.

A API lê apenas pares coerentes, usa o fallback global existente e recusa a escrita em uma chave com vínculo divergente. A verificação da escrita ocorre na transação do upsert. A migration preserva os registros legados para revisão.

A consulta administrativa aceita um único ID positivo na URL. O PATCH aceita a loja apenas no corpo. A API rejeita uma seleção inválida antes de aplicar o fallback ou gravar. Isso evita que um seletor ambíguo direcione uma operação para o global. O [contrato](../api/parameters.md#como-selecionar-a-loja) distingue uma definição sem valor de uma definição ausente para permitir a primeira gravação na Web.

## Consequências

A renumeração continua disponível para cadastros válidos. Enquanto houver parâmetros vinculados, excluir uma loja exige tratar essas dependências. A API não oferece exclusão de valores. A [rotina de atualização](../api/parameters.md#atualização-e-registros-históricos) orienta a revisão de divergências sem expor os valores. O alcance administrativo das permissões permanece na [H-09](../human-actions.md#h-09).
