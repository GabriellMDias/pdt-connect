# ADR 0003 — Evoluir dados e clientes com compatibilidade

**Estado** Aceita

**Data** 2026-11-12

## Contexto

O PDT Connect tem PostgreSQL próprio, operações integradas ao VRMaster e clientes que mantêm estado local. O Mobile pode guardar lançamentos pendentes enquanto está offline. TVs podem continuar reproduzindo conteúdo já baixado. Os componentes são atualizados em momentos diferentes.

## Decisão

Evoluir o PostgreSQL próprio com migrations incrementais, preservando o histórico já aplicado. Manter os acessos de integração sob os serviços existentes e os controles de cada fonte. No Mobile, preservar escrita local, outbox e recibos idempotentes. No Display, preservar a configuração válida durante falhas transitórias e respeitar a revogação de credenciais.

## Consequências

Mudanças em contratos ou persistência precisam prever coexistência de versões, reenvio, recuperação e dados criados antes da mudança. A validação deve exercitar as fronteiras afetadas em bancos descartáveis e aparelhos representativos conforme o risco.

Detalhes operacionais ficam nos guias de cada área. [Arquitetura Mobile](../../guides/Mobile-Arquitetura-e-Operacao.md) · [PDT Display](../../apps/pdt-display/README.md) · [Backup e restauração](../../guides/backup-e-restauracao.md)
