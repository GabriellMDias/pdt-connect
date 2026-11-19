# Ajustes manuais do Resultado Diário — 2026-11-19

Rodada sobre `733d61c` na `main`, com Node 24.13.0 e pnpm 10.34.9. O ensaio usa login, guards, controllers, Prisma e PostgreSQL 16 descartável. O OpenAPI deriva dos decorators reais e as respostas HTTP passam pelos schemas exportados. [Contrato](../api/daily-result-edit-values.md)

## Evidência

1. GET e PUT rejeitam requisições sem JWT. O GET requer `dre:consultar` e o PUT requer `dre:consolidar`. Uma sessão com apenas `dre:editar-valores`, código que habilita a ação na Web, recebe `403` no PUT.
2. A matriz inclui centros sem registros, centro com situação nula e centro com duas linhas na competência. Verifica soma, participação, valores diretos, visibilidade e motivos de somente leitura.
3. Alvos inexistentes, campos repetidos e linhas não editáveis são recusados. Um lote com duplicidade detectada após gravar uma mudança anterior é revertido.
4. Uma restrição temporária rejeita a segunda entrada de auditoria. O PostgreSQL reverte a criação e a atualização de valores e a primeira entrada de auditoria.
5. Uma gravação bem-sucedida gera uma entrada por campo alterado com valor anterior e usuário. A linha existente mantém sua data original, a nova usa o primeiro dia do mês e a repetição do lote mantém os mesmos registros de auditoria.
6. Enviar somente zero para um centro sem resultado deixa o mês sem nova linha. Com valor diferente de zero, o primeiro lançamento pode levar a situação mensal a `CONSOLIDATED` por inferência. A situação explícita da outra loja é preservada quando ela recebe ajustes.

## Validação local

| Verificação | Resultado |
| --- | --- |
| OpenAPI e HTTP focais | Oito testes aprovados, incluindo seis cenários e o agrupador |
| Lint dos três arquivos TypeScript da API | Aprovado com zero avisos |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes com 879 testes e seis testes do gerador Prisma aprovados |
| `pnpm --filter ./apps/api run test:dre` | 19 testes Jest e 12 de integração SQL aprovados |
| `pnpm docs:generate` e `pnpm validate:foundation` | 114 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm test:contracts` | 25 testes OpenAPI e 261 HTTP aprovados, sem skips |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados. Portal com 25 contratos e 161 operações |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados. O build padrão exclui o portal e as referências |

O lint geral manteve 27 avisos fora dos arquivos alterados. Os logs locais ficam em `.temp/pdt-connect-local`, ignorada pelo Git.

## Limites

A prova usa dados sintéticos, uma competência e ajustes sequenciais. O catálogo da Web exibe o contrato. A interação do modal **Editar valores** e a coordenação entre edições concorrentes têm escopo próprio. [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)
