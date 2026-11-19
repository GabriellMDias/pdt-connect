# Catálogo de mídias e playlists do Display — 2026-11-19

Rodada a partir de `d78cedc` na `main`, com Node 24.13.0 e pnpm 10.34.9. O OpenAPI vem dos decorators do controller e dos DTOs. O significado dos dados foi revisto junto aos metadados de `DisplayMedia`, `DisplayMediaPlaylist` e `DisplayMediaPlaylistItem`. [Contrato](../api/display-media.md)

## Evidência

Seis cenários usam as migrations, Prisma, login, guards, configuração Multer e armazenamento de arquivos reais. O PostgreSQL 16 e os diretórios são descartáveis.

1. As 12 rotas exigem JWT e a concessão própria de consulta ou gestão.
2. Imagem e vídeo passam pelo multipart. MIME, extensão, assinatura, teto do Multer e limite do tipo são exercitados. Reenvio devolve a mídia original e limpa a área de entrada.
3. Paginação, filtro e prévia com MIME, bytes, cabeçalhos, `206`, `304` e `416`. Um objeto ausente produz erro distinto da falta da linha. Reenviar os mesmos bytes restaura a prévia com o mesmo ID.
4. Playlist vazia, título aparado, duração padrão, listagem paginada e edição. Um PATCH com título nulo chega a `500` sem mudar os dados ou as revisões. A edição válida incrementa a revisão de conteúdo dos Displays com vínculos ativos e inativos.
5. A mesma mídia entra em itens distintos. A ordem aceita o conjunto completo e recusa IDs incompletos, duplicados ou de outra playlist.
6. Falha de SQL ao atualizar a revisão reverte a remoção do item e a mudança de ordem. Um vínculo inativo impede a exclusão da playlist. Excluir após retirar os vínculos apaga os itens e preserva as mídias.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| Contrato focal | Oito testes aprovados. Inclui exportação, seis cenários HTTP e o agrupador |
| Tipos e lint focal da API | TypeScript sem emissão aprovado na revisão final. Sete arquivos passaram no lint com zero avisos |
| `pnpm test:api --runInBand display-media` | Três suítes com 16 testes aprovados |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes com 879 testes e seis testes do gerador Prisma aprovados |
| `pnpm docs:generate` e `pnpm validate:foundation` | 109 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm test:contracts` | 20 testes OpenAPI e 228 HTTP aprovados, sem skips |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados. Portal com 20 contratos e 131 operações |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados. O build padrão exclui referências e portal e rejeita imports internos |

O inventário reúne 63 controllers, 365 rotas, 211 DTOs e 191 resumos de operação.

Na primeira execução focal, o Swagger inferiu tipo numérico para o enum de valor único do campo `deleted`. A anotação passou a declarar o booleano e o teste comparou a exportação com a resposta HTTP da exclusão.

O lint geral manteve 27 avisos fora dos arquivos alterados. Os logs locais ficam ignorados em `.temp/pdt-connect-local`.

## Limites

O MP4 da fixture contém apenas o cabeçalho que o upload inspeciona. O ensaio mede o contrato HTTP, a gravação e a entrega de bytes. Decodificação em TV e integridade em cenários concorrentes de publicação exigem suas próprias provas. [Continuidade do Display](../applications/display/content-continuity.md) · [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)

A possibilidade de objeto órfão após falha de criação da linha vem da ordem das operações no serviço. O erro SQL induzido neste ensaio corresponde à atualização da revisão do Display depois de alterar uma playlist.
