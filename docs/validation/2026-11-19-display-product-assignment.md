# Listas de produtos vinculadas ao Display — 2026-11-19

Rodada a partir de `db4cb02` na `main`, com Node 24.13.0 e pnpm 10.34.9. A referência OpenAPI vem dos decorators do controller. A projeção da loja usa os campos já documentados em `StoreEntity`. [Contrato](../api/display-product-listing-assignments.md)

## Evidência

Seis cenários usam login, guards, controller, serviços e Prisma reais em PostgreSQL 16 descartável.

1. As seis rotas distinguem concessões simples e combinadas. Sem autorização o guard rejeita antes de validar UUID. Uma tela sem loja retorna `displayStoreId: null`.
2. Disponibilidade filtra listas ativas, busca por trecho, pagina e retorna o cadastro da loja da lista. A fixture inclui uma lista de outra loja e confere nomes nulos e vazios.
3. Criação exige uma lista ativa, evita duplicidade, permite vínculos em telas distintas e exclui do seletor listas com vínculo ativo ou inativo. O GET administrativo inclui contagem de produtos e destaques.
4. Ativar um vínculo preserva o status do catálogo. A reordenação exige o conjunto completo de vínculos da tela, inclusive inativos. O teste exerce lacuna anterior e tentativa com ID de outra tela.
5. Uma restrição de posição induzida no banco da fixture causa rollback da desvinculação. A repetição após retirar a restrição compacta a ordem e preserva a lista, os itens e o vínculo em outra tela.
6. Duas inclusões concorrentes mantêm a ordem única. O serviço de snapshot recebe listas vazias e altera o hash após inclusão, reordenação e desativação. Ele exclui listas e vínculos inativos. As revisões persistidas de configuração e conteúdo ficam com os valores originais.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| Contrato focal | Oito testes aprovados, incluindo exportação, seis cenários HTTP e o agrupador |
| `pnpm test:api --runInBand display-product-listing` | Oito suítes com 54 testes aprovados |
| Lint focal da API | Cinco arquivos aprovados com zero avisos |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes com 879 testes e seis testes do gerador Prisma aprovados |
| `pnpm docs:generate` e `pnpm validate:foundation` | 110 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm test:contracts` | 21 testes OpenAPI e 235 HTTP aprovados, sem skips |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados. Portal com 21 contratos e 137 operações |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados. Portal e referências excluídos do artefato do produto |

O inventário tem 63 controllers, 365 rotas, 211 DTOs e 197 resumos de operação.

A primeira fixture esperava nomes nulos ao omitir os campos da loja. O banco aplica o padrão de string vazia. A fixture passou a criar uma loja com nulos explícitos e verificou que a consulta preserva as duas representações.

O lint geral manteve 27 avisos fora dos arquivos alterados. Os logs locais ficam ignorados em `.temp/pdt-connect-local`.

## Limites

O cenário de snapshot verifica as associações e a revisão com listas vazias e rejeita tentativa de acesso a ERP ou imagens. A leitura de preços e a entrega de arquivos têm ensaio próprio. O contrato atual permite listas de outras lojas. Mudanças nessa regra exigem revisar os consumidores e tratar a compatibilidade em rodada própria. [Entrega de conteúdo](../api/display-content.md) · [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)
