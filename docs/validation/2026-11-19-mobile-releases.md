# Contrato de releases Android do Mobile — 2026-11-19

Rodada a partir de `b2c76fc` na `main`, com Node 24.13.0 e pnpm 10.34.9. A referência vem dos decorators dos dois controllers. Os schemas comuns de artefato, anexo e erro são reutilizados pelo Display. Cada canal mantém seu valor literal de produto e suas operações. [Contrato](../api/mobile-releases.md)

## Evidência

O ensaio usa JWT, guard, Multer, serviço, Prisma, PostgreSQL 16 e arquivos em diretório efêmero. O cliente de atualização Mobile faz a consulta pelo HTTP de loopback com apenas a URL de ambiente substituída. Seis cenários exercitam os seguintes pontos.

1. Concessões administrativas, ausência de identidade e isolamento de registros e permissões do Display. O cliente Mobile interpreta `404` dos metadados como ausência de release.
2. Rascunho, hash/tamanho, autor, download administrativo, unicidade por canal e rejeição de extensão, conteúdo e tamanho inválidos.
3. Upload de build inferior, destaque prioritário e fallback por data de publicação. O PATCH remove o destaque sem promover outra linha, e o cliente lê a versão publicada.
4. Anexo, bytes, ETag fraco, `206`, `304` e `416` nas duas rotas. O mesmo link público obtido antes da despublicação passa a entregar outra APK.
5. Falha SQL induzida apenas na fixture, com remoção do arquivo movido, rollback do destaque e novo envio bem-sucedido depois de remover a restrição.
6. Falha do DTO após o Multer, com um temporário residual e sem arquivo final ou release criada.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| Contratos focais Mobile e exportação Display | Nove testes aprovados, incluindo os seis cenários Mobile, o agrupador e duas exportações |
| Jest focal de `mobile-updates.service` com `--detectOpenHandles` | Quatro testes aprovados |
| TypeScript e lint focais da API | Compilação sem emissão e lint dos cinco arquivos de metadata e controllers aprovados, com zero avisos no lint focal |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes com 879 testes e seis testes do gerador Prisma aprovados |
| `pnpm docs:generate` e `pnpm validate:foundation` | 107 referências, links, 11 testes de documentação e sete de política aprovados |
| `pnpm test:contracts` | 18 testes OpenAPI e 214 HTTP aprovados, sem skips |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados. O portal apresenta 18 contratos e 113 operações e abre a seleção Mobile |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados. Referências e portal ficam fora do artefato do produto |

O inventário manteve 63 controllers, 365 rotas e 211 DTOs, com 173 resumos de operação. A comparação estrutural do OpenAPI Display com a revisão inicial confirmou as mesmas operações, tipos e campos obrigatórios. A ordem de alguns campos mudou com a extração da base compartilhada.

O lint geral registrou 27 avisos fora dos arquivos alterados. Os logs ficam ignorados em `.temp/pdt-connect-local`. Os resultados se referem ao ambiente local.

## Limites

Os arquivos sintéticos verificam o fluxo de armazenamento e distribuição da API. Assinatura, proxy e instalação em coletor exigem homologação separada. A prova de entrega consulta duas publicações sequenciais e não mede concorrência de uploads. As migrations, handlers e regras de release permanecem na revisão inicial. O plano registra a investigação de temporários e de integridade do download Mobile. [Plano](../implementation-plan.md#próximos-incrementos-de-documentação) · [H-03](../human-actions.md#h-03)
