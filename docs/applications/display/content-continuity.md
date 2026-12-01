# Continuidade de conteúdo no PDT Display

O PDT Display mantém a programação e a listagem de produtos no armazenamento do dispositivo. O manifesto identifica a programação por um número de revisão e os produtos por um identificador próprio. A revisão solicitada pode aparecer nos diagnósticos antes de ficar disponível para exibição. [Sincronização](../../../apps/pdt-display/src/content/content-sync.ts) · [Dicionário do cache](../../references/database/display-cache.md)

O [contrato de entrega da API](../../api/display-content.md) define autenticação, revisões, autorização dos arquivos e cache HTTP. Seu ensaio com PostgreSQL e ERP sintético também alimenta a sincronização deste app e reabre os arquivos e o SQLite, preservando os produtos ACTIVE quando a consulta ao ERP falha.

| Situação | Comportamento |
| --- | --- |
| A API está indisponível ou envia manifesto inválido | A sincronização termina com erro e a seleção continua a partir da programação ACTIVE gravada. |
| A API envia revisão de programação anterior à ACTIVE | A sincronização rejeita a revisão anterior. |
| Uma revisão nova está em preparação | O app mantém a programação anterior como ACTIVE e baixa os arquivos para STAGING. A mídia de playlist passa pela conferência de tamanho e SHA-256. A imagem de produto usa o `imghash` como chave e passa pela conferência de existência e tamanho. |
| O download falha depois de outros arquivos terem sido validados | A revisão fica pendente. A próxima tentativa pode reaproveitar a mídia já validada e baixar o que falta. |
| Falha a promoção dos produtos | A transação SQLite restaura a revisão ACTIVE e seus itens. A notificação de programação nova ao player ocorre após a persistência da programação e a promoção dos produtos, quando aplicável. |
| O item em reprodução continua elegível na revisão nova | O player preserva o item quando o identificador da entrada, a mídia e o SHA-256 coincidem. |
| Uma programação vazia válida entra em ACTIVE | A seleção de mídia passa ao estado ocioso. A limpeza conserva o arquivo órfão enquanto a telemetria ainda o aponta como item em reprodução. |

A programação usa arquivos JSON e os produtos usam SQLite. A atomicidade verificada nesta entrega é a da promoção dentro do SQLite. A recuperação após encerramento abrupto entre gravações nos dois formatos é um cenário distinto. [Programação persistida](../../../apps/pdt-display/src/content/content-store.ts) · [Transação de produtos](../../../apps/pdt-display/src/content/product-database.ts) · [Transição do player](../../../apps/pdt-display/src/player/player-domain.ts)

## Validação

Execute `pnpm test:display:continuity` na raiz com a versão Node de `.node-version`. A suíte usa a implementação do cliente HTTP, da sincronização, do armazenamento e da seleção do player. Um servidor sintético em loopback fornece manifestos e arquivos. O SQLite e os arquivos são reais, gravados em diretório temporário. Adaptadores de teste fornecem as interfaces nativas do Expo e o cálculo de SHA-256.

Os quatro cenários verificam falha parcial e reabertura do armazenamento, rejeição de manifesto ou mídia inválida, rollback na promoção SQLite e limpeza após a liberação do item atual. O perfil `pnpm validate:display` executa a suíte junto dos demais checks do app. [Evidências](../../validation/2026-11-13-display-continuity.md)

Na homologação em Android TV, reproduza uma mídia já baixada, interrompa a conexão durante a sincronização e reabra o aplicativo. Confira a programação visível, os preços da última revisão válida e a retomada quando a conexão voltar. Repita a troca por uma programação vazia e observe o fim da seleção da mídia anterior. A suíte local exercita a decisão do player e os dados que ele lê. Decodificação, ciclo de vida do app e reprodução em tela dependem do aparelho. [Homologação](../../human-actions.md#h-03)
