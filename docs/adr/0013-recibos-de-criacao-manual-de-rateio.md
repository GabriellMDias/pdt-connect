# ADR 0013 — Identificar tentativas de criação manual de tipos de rateio

**Estado** Proposta

**Data** 2026-12-19

## Contexto

Na criação com ID automático, o VRMaster confirma o cabeçalho antes de o PDT salvar o cadastro. Se a resposta se perder, repetir o POST pode criar outro tipo. A [importação Sankhya](0012-recibos-de-rateio-sankhya.md) identifica a operação pelo código de origem. No cadastro manual, duas criações com os mesmos dados podem representar intenções distintas.

## Decisão

Aceitar uma `Idempotency-Key` opcional, gerada pelo cliente para cada nova criação com ID automático e reutilizada nos reenvios. Gravar no schema auxiliar `pdtconnect` um recibo com a chave, o usuário, o resumo da requisição e o ID do VRMaster na mesma transação do cabeçalho. Preservar o fluxo dos clientes sem chave.

Permitir a retomada de uma reserva do mesmo usuário e conteúdo somente com cabeçalho intacto, sem itens nem vínculo local e com `pdt_started_at` nulo. Confirmar essa marca no ERP antes de iniciar a gravação pelo Prisma. A transação final do ERP confere novamente o cabeçalho vazio, insere os itens sem apagar dados existentes e confirma `pdt_type_id` no recibo.

## Consequências

Uma repetição compatível já concluída devolve o cadastro sem novo aviso. Se houver marca de início sem ID local confirmado no recibo, exigir conciliação mesmo que o vínculo tenha mudado ou desaparecido. A marca pode anteceder uma falha sem gravação local. Aceitamos essa necessidade de conferência para evitar uma criação duplicada. [Contrato e retomada](../api/cost-center-types.md)
