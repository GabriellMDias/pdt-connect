# ADR 0014 — Recuperar o aviso de criação manual de rateio

**Estado** Proposta

**Data** 2026-12-19

## Contexto

O [recibo da criação manual](0013-recibos-de-criacao-manual-de-rateio.md) confirma os itens no VRMaster antes de a API gravar o aviso no PDT. Uma interrupção nesse intervalo deixava a caixa de entrada sem o aviso mesmo após o reenvio. O conteúdo de uma notificação pode vir de outros fluxos e o usuário pode excluir o vínculo da caixa. Nenhum desses sinais identifica com segurança uma tentativa pendente.

## Decisão

Em novas criações manuais com chave, gravar uma pendência no PDT junto com o tipo e seus itens. Após o commit do ERP ou a validação de um reenvio compatível, remover a pendência pelo ID local e pela chave dentro da transação que salva o aviso e seus destinatários. Somente quem removeu a linha pode criar o aviso. Sem destinatários, a transação encerra a pendência.

## Consequências

O rollback do aviso preserva a pendência. O reenvio depende do mesmo autor, chave e conteúdo e do recibo confirmado. Não há reprocessamento automático nem criação retroativa de avisos. A caixa persistida continua sendo a referência quando há falha no disparo posterior de SSE ou e-mail. [Procedimento e limites](../api/cost-center-types.md#recuperação-do-aviso)
