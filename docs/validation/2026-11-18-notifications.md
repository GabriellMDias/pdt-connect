# Contrato de notificações e SSE — 2026-11-18

Rodada a partir de `cf43def` na `main`, com Node 24.13.0 e pnpm 10.34.9. O [guia canônico](../api/notifications.md) descreve as seis operações existentes, o conteúdo e os vínculos de destinatário. A regra do serviço, validators, guard, schema e fluxos de envio permanecem os mesmos.

A exportação Swagger recebeu respostas de página/contagem, nulls, payload JSON livre e mídia `text/event-stream`. O inventário AST passa a reconhecer o `@Sse` existente como GET: o acréscimo no inventário não cria endpoint de produto. Os metadados de `Notification`/`NotificationRecipient` distinguem contexto ausente, leitura desfeita e conteúdo mantido após exclusão do último vínculo.

## Evidência de comportamento

Sete cenários usam bootstrap, login/JWT, serviços reais, Prisma e PostgreSQL 16 descartável. `EmailService` e `ParametersService` são reais, com envio desabilitado por parâmetro sintético. Não há banco existente, destinatário real ou SMTP externo.

- As seis operações recusam identidade ausente/inválida; a consulta recusa usuário desativado. Qualquer usuário autenticado ainda cria para destinatários informados, inclusive inativos ou array vazio.
- JSON mantém objetos, arrays, escalares e null. DTO, FK ou destinatário duplicado recusam a gravação inteira, sem conteúdo/vínculo parcial.
- Paginação, ordenação e contagem não lida permanecem por identidade; leitura, lote e exclusão não alteram outros destinatários. Excluir o último vínculo mantém o conteúdo.
- Duas conexões SSE reais observam eventos isolados. Um evento posterior funciona como barreira de ordenação para provar ausência de eventos alheios, sem espera arbitrária. A reconexão não reenvia histórico.
- A conexão aberta continua recebendo após desativação; uma nova é recusada. O teste encerra leitores, requests e intervalos antes de fechar a aplicação.

A autenticação SSE foi exercitada por Bearer e pela query usada no EventSource. O parser de teste apenas observa frames; não chama `emit` nem injeta respostas. O ensaio não aguarda o ping de 25 segundos, cuja periodicidade está descrita a partir da implementação, e não prova SMTP real ou entrega entre processos.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| Contratos focais de notificações | Nove testes aprovados: exportação, sete cenários HTTP e agrupador, sem skips |
| Serviço de notificações com `--detectOpenHandles` | Oito testes aprovados; nenhum handle aberto apontado |
| Lint focal com `--max-warnings=0` | Aprovado sem avisos |
| `pnpm docs:generate` | 106 artefatos; inventário de 365 rotas/211 DTOs e 167 resumos Swagger, incluindo o SSE já existente |
| `pnpm validate:foundation` | Referências e links válidos; 11 testes de documentação e sete de política aprovados |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes/879 testes unitários e seis testes do gerador aprovados |
| `pnpm test:contracts` | 17 testes OpenAPI e 207 HTTP aprovados, sem falhas ou skips |
| `pnpm validate:web` | Build, lint sem erros, tipos dos exemplos e 108 testes aprovados |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados; mídia SSE navegável e totais de 17 contratos/107 operações conferidos |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados; portal/referências continuam fora do build do produto |

O lint geral da API mantém 27 avisos em arquivos fora do escopo, sem erros; o focal terminou sem avisos. A Web mantém o aviso de dependência de `useCallback` em `useRestExcTop.ts` e de tamanho dos chunks Vite. Diff, links e ausência de alterações nos serviços, guards, schema e migrations foram conferidos. Os logs ficam ignorados em `.temp/pdt-connect-local`; nenhuma CI remota ou publicação foi executada.

## Limites e decisões

A [H-10](../human-actions.md#h-10) acompanha consumidores/permissão de criação e encerramento de streams revogados. Não foi escolhido um novo comportamento de negócio. Durabilidade/replay, retenção, payload e homologação da Web/SMTP ficam no [plano](../implementation-plan.md#próximos-incrementos-de-documentação).

Apps nativos, dependências, banco físico, CI e implantação permanecem fora da mudança. O portal apresenta a especificação sem abrir uma sessão autenticada ou enviar notificações reais.
