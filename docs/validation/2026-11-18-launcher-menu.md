# Contrato das seções compartilhadas de menu — 2026-11-18

Rodada a partir de `30c93a7` na `main`, com Node 24.13.0 e pnpm 10.34.9. O [guia canônico](../api/launcher-menu.md) descreve as quatro rotas existentes de `launcher-menu/sections`, os consumidores Web e os vínculos lógicos do dicionário. Não muda a implementação do serviço, os validators, os guards ou a persistência.

Foram acrescentados metadados Swagger às entradas/respostas e uma exportação parcial pelo helper existente, sem providers de negócio ou conexões. A referência de `LauncherMenuSection` agora distingue a raiz (`NULL`), as chaves estáveis, as regras HTTP e a ausência de FK de pai. O portal apresenta a nova especificação e verifica sua navegação.

## Evidência de comportamento

Sete cenários HTTP usam bootstrap, login/JWT, DTOs, guards, serviço, Prisma e PostgreSQL 16 reais em container descartável, sem URL externa ou banco existente. Corpos JSON passam pelo Ajv contra o contrato exportado.

- Identidade ausente, inválida e desativada; consulta sem concessão adicional e manutenção por qualquer uma das permissões ativas de relatórios/dashboards. Uma concessão por loja continua permitindo a escrita global; admin mantém o bypass.
- Criação com trim e chave gerada, descarte de campos extras, pais estáticos/dinâmicos, raiz e ordenação.
- Limites de DTO, UUID, pai inexistente, PATCH parcial e os nulls legados: nome null preserva, pai null limpa, ícone/ordem null falham com `500` sem alterar esses valores.
- Recusa de pai próprio/descendente e ciclo preexistente alcançado. Dados legados com pai órfão, ícone textual e ordem fora do limite HTTP continuam listáveis.
- Exclusão bloqueada por filho e lançadores de relatórios/dashboards desabilitados; depois da remoção dos vínculos, exclui apenas a seção e devolve `404` ao repetir.

A exportação sem conexões verifica determinismo, quatro operações, schemas de entrada/saída, datas e nulls. A comparação com respostas reais detectou uma inferência incorreta de booleano literal pelo Swagger; o schema usa a composição já adotada pelo Display para representar `deleted: true`.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| Contratos focais do menu | Nove testes aprovados: exportação, sete cenários HTTP e agrupador |
| Serviço existente, inclusive `--detectOpenHandles` | Quatro testes aprovados; o diagnóstico não apontou handles abertos |
| Lint focal com `--max-warnings=0` | Aprovado sem avisos |
| `pnpm docs:generate` | 104 artefatos gerados; inventário preserva 364 rotas e 211 DTOs, agora com 159 resumos |
| `pnpm validate:foundation` | Referências e links válidos, 11 testes de documentação e sete de política aprovados |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes/879 testes unitários e seis testes do gerador aprovados |
| `pnpm test:contracts` | Repetição completa aprovada: 15 testes OpenAPI e 192 HTTP, sem falhas ou skips |
| `pnpm validate:web` | Build, lint sem erros, tipos dos exemplos e 108 testes aprovados |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados; novo contrato navegável e totais de 15 especificações/99 operações conferidos |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados; portal e referências continuam fora do produto |

Na primeira execução ampla, duas fixtures de despesas/saúde falharam antes dos cenários porque os containers PostgreSQL não ficaram prontos no prazo. O mesmo comando passou integralmente na repetição após o término dos builds concorrentes, sem alterar harness, prazos ou gates. O teste do portal também detectou uma contagem fixa antiga de 95 operações; ela foi atualizada para as 99 verificadas.

O lint geral da API mantém 27 avisos em arquivos fora do escopo, sem erros; o focal terminou sem avisos. A Web mantém o aviso de dependência de `useCallback` em `useRestExcTop.ts` e de tamanho dos chunks Vite. O primeiro ensaio Jest focal emitiu aviso de encerramento; repetido com `--detectOpenHandles`, aprovou sem apontar handles. A causa do aviso não foi determinada e o perfil completo da API encerrou com sucesso. Links e diff foram conferidos com `git diff --check`. Nenhuma CI remota ou publicação foi executada.

## Limites e continuidade

As contagens de dependências e a exclusão não têm transação ou FK de pai. A prova é sequencial; não garante integridade sob gravações concorrentes. Endurecer nulls, alterar permissões ou coordenar a exclusão exigem mudança própria e revisão dos consumidores, conforme o [plano](../implementation-plan.md#próximos-incrementos-de-documentação).

As provas não executam os relatórios/dashboards, não substituem a jornada Web completa e não mudam o gate de produção do Report Builder. Não houve migração, mudança de frameworks, configuração de CI, publicação ou operação de produção.
