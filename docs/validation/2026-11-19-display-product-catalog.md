# Cadastro de listas de produtos do Display — 2026-11-19

Rodada a partir de `48ba128` na `main`, com Node 24.13.0 e pnpm 10.34.9. O OpenAPI é extraído dos decorators do controller. O ensaio usa JWT, guards, serviços, Prisma e SQL reais com PostgreSQL 16 descartável. O ERP tem banco separado, dados sintéticos e role de leitura. [Contrato](../api/display-product-listing-catalog.md)

## Evidência

1. As 12 operações distinguem autenticação de concessão de leitura ou de escrita. Os cenários de sucesso exercitam os dois conjuntos de concessões aceitos.
2. O catálogo cria e pagina pelo PDT. A prova verifica a loja na resposta, o corte de espaços, o status padrão e as variantes resumo e detalhe.
3. A busca usa o complemento ativo da loja. A prova confere preços decimais em texto, código de barras com zeros, caminhos mercadológicos e rejeição da loja divergente.
4. Um ID indisponível rejeita a inclusão inteira. Após uma alteração no ERP sintético, o detalhe mantém o item selecionado com projeção mínima. A remoção usa o PDT. Revogar leitura na fixture produz falha de consulta sem escrever itens.
5. O cache local serve os bytes e headers da imagem, `206` por intervalo, `304` por ETag e `416` por intervalo fora do arquivo. Ativar o destaque exige imagem. Desativar o destaque preserva a seleção.
6. Um trigger temporário faz a troca confirmada de loja falhar depois da limpeza. O rollback restaura os itens. A nova tentativa troca a loja e preserva o vínculo inativo, que ainda bloqueia a exclusão. Após retirar esse vínculo, a exclusão remove os itens em cascata.

## Validação local

| Verificação | Resultado |
| --- | --- |
| OpenAPI e HTTP focais | Oito testes aprovados, incluindo seis cenários HTTP e o agrupador |
| `pnpm test:api --runInBand display-product-listing` | Oito suítes e 54 testes aprovados |
| Lint dos quatro arquivos TypeScript da API | Aprovado com zero avisos |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes com 879 testes e seis testes do gerador Prisma aprovados |
| `pnpm docs:generate` e `pnpm validate:foundation` | 111 artefatos e links verificados, 11 testes de documentação e sete de política aprovados |
| `pnpm test:contracts` | 22 testes OpenAPI e 242 HTTP aprovados, sem skips |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados. Portal com 22 contratos e 149 operações |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados. Build padrão exclui o portal e as referências |

A primeira execução focal usou um identificador acima do limite de 12 caracteres do harness de PostgreSQL. A fixture passou a usar `display_erp`.

O lint geral manteve 27 avisos fora dos arquivos alterados. Os logs locais ficam em `.temp/pdt-connect-local`, ignorada pelo Git.

## Limites

A prévia usa um PNG sintético no cache e o ensaio bloqueia saídas ao provedor de imagens. A prova de troca de loja é sequencial. Interações concorrentes com inclusões, jornadas da Web e homologação com dados do VRMaster ficam fora desta evidência. [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)
