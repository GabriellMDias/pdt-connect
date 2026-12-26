# ADR 0012 — Retomar importações Sankhya pelo recibo da cópia no VRMaster

**Estado** Proposta

**Data** 2026-12-19

## Contexto

A Web e a rotina agendada copiam um tipo de rateio no VRMaster antes de associar o código Sankhya e criar o aviso no PDT. Uma desconexão pode liberar o bloqueio de sessão depois do primeiro commit. A ausência do vínculo local, sozinha, deixa o resultado da cópia desconhecido. Tipos distintos podem ter a mesma descrição.

## Decisão

Registrar no schema auxiliar `pdtconnect` um recibo por código Sankhya, com ID de tipo único, na transação que grava o cabeçalho e os itens. Seguir a mesma fronteira de persistência dos [recibos Mobile](../applications/mobile/background-transmission.md#recibos-e-efeitos-na-api), com tabela e identidade próprias.

Na repetição, usar o ID registrado e conferir a entrada e a cópia antes de associar o código. Preservar vínculos existentes. Somente a transação que preencher o vínculo local pode criar o aviso daquele processamento. Divergências exigem conferência.

## Consequências

O ERP guarda a evidência da cópia mesmo quando a resposta do commit se perde. A tabela pertence ao PDT, acompanha o backup do ERP e não exige alteração das tabelas nativas ou migration no PostgreSQL próprio. A estrutura e as permissões precisam estar disponíveis antes de processar códigos pendentes.

Cópias históricas sem recibo, versões coexistentes e restaurações parciais exigem reconciliação. A representação usada no resumo precisa continuar legível em futuras versões. Uma mudança de formato exige estratégia explícita para os recibos já gravados. [Contrato e operação](../api/cost-center-imports.md#falhas-e-retomada) · [Compatibilidade](0003-compatibilidade-de-dados-e-clientes.md)
