# Exemplos vivos de confirmação e detalhes — 2026-11-18

Rodada a partir de `8d9ada4` na `main`, com Node 24.13.0 e pnpm 10.34.9. O [guia canônico](../components/dialogs.md) e os metadados de ConfirmModal/NotificationDetailsModal substituem orientações genéricas por contratos conferidos nos componentes e consumidores existentes.

## Escopo e evidência

Dois exemplos TSX entram explicitamente no host compartilhado pelo navegador e portal. Usam os componentes reais, React/MUI e CSS PDT, com callbacks e dados sintéticos; não importam regras paralelas nem acessam API/banco. Nenhum arquivo de runtime em `apps/web/src` ou nos demais apps muda.

Seis novos cenários verificam:

- ConfirmModal não confirma ao abrir/cancelar; os três caminhos de cancelamento chamam o callback, e interação no conteúdo não fecha.
- Enter no botão inicia uma tentativa. Durante loading, os três botões e o fundo não repetem confirmação/cancelamento. Uma resposta sintética recusada mantém a modal aberta; retry explícito e conclusão geram um efeito local.
- O tom destrutivo mantém o rótulo fornecido desativado até a resposta do consumidor.
- Detalhes não montam sem item. Título/mensagem são texto com HTML escapado e quebras de linha; data válida usa locale do navegador, inválida preserva o texto, e o payload não é apresentado.
- Fechar detalhes por teclado ou fundo não altera o vínculo não lido. O conteúdo não dispara fechamento.
- A confirmação clara e os detalhes escuros encaixam conteúdo sintético em 390×844. A captura dos detalhes foi conferida visualmente e fica ignorada em `.temp/pdt-connect-local/living-modal-examples.png`.

O portal abre ambos os exports em iframes isolados: confirmação com falha/retry e detalhes sem efeitos. A mesma fonte TSX gera a referência Markdown, sem cópia manual. A suíte passa de oito para dez exemplos, 29 cenários nos exemplos e 21 nas fixtures, totalizando 50 cenários.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| `pnpm test:components` | Tipos e 55 testes aprovados, sem skips: 50 cenários e cinco agrupadores; seis cenários novos |
| `pnpm docs:generate` | 106 artefatos; apenas catálogo Web e seu hash mudam entre as referências geradas |
| `pnpm validate:foundation` | Referências e links válidos; 11 testes de documentação e sete de política aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos dos exemplos e 108 testes aprovados |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados; os dez exports abrem isolados e os dois novos exemplos são exercitados no portal |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados; portal, referências e exemplos permanecem fora do build do produto |

A primeira execução da fundação recusou dois links relativos com query no novo guia. Os destinos foram ajustados ao arquivo canônico de demonstrações e a execução completa passou. A Web mantém o aviso de dependência de `useCallback` em `useRestExcTop.ts` e de tamanho dos chunks Vite; os arquivos de runtime continuam sem diff. Diff e links foram conferidos novamente após o texto final. Logs e captura ficam ignorados em `.temp/pdt-connect-local`. Não houve execução remota da CI ou publicação.

## Limites e continuidade

As modais próprias têm role/aria-modal e botão Fechar nomeado, mas não implementam associação de título/descrição, foco inicial, confinamento/restauração ou Escape. O guia diferencia esse contrato de WorkspaceDialog e ConfirmDialog do GridForm; esta rodada não introduz uma regra nova ou certificação de acessibilidade.

O bloqueio por loading é local e depende do consumidor; não comprova autorização/idempotência da API, coordenação de duas requisições, retomada após perda de rede ou o fluxo completo de exclusão em cada feature. A fixture controla respostas locais de forma explícita. A apresentação dos detalhes não substitui a prova HTTP/SSE nem a homologação Web/SMTP de notificações.

Padronização de acessibilidade, sobreposição de modais, conteúdo longo e confirmação/retry nas features seguem no [plano](../implementation-plan.md#próximos-incrementos-de-documentação), com revisão dos consumidores antes de mudar comportamento. Não há nova dependência humana, alteração de schema, CI, dependências, publicação ou produção.
