# Cadastro do Resultado Diário — 2026-11-19

Rodada sobre `752f8ec` na `main`, com Node 24.13.0 e pnpm 10.34.9. O OpenAPI deriva dos decorators do controller. O ensaio usa HTTP, JWT, guards e Prisma reais, migrations versionadas e dois bancos PostgreSQL 16 descartáveis. O banco ERP tem estrutura e dados sintéticos e uma role de leitura. [Contrato](../api/daily-result-config.md)

## Evidência

1. As seis rotas devolvem `401` sem JWT e `403` sem a concessão. Inativar a permissão também bloqueia um token já emitido.
2. Criação e listagem conferem defaults, nulls e valores JSON. A ordenação resolve empates pelo ID e somente o texto `true` inclui inativas.
3. Regras da fonte rejeitam configuração inválida. Um PATCH inválido preserva o JSON gravado. Repetir o DELETE mantém a linha armazenada, desativada e oculta.
4. O VRMaster sintético fornece contagens, rótulos e contas fiscais distintas. Revogar SELECT causa falha das opções e a listagem PDT continua disponível.
5. O seed real repõe uma chave ausente e preserva rótulo, ordem, estilo, exceções, atividade e visibilidade já gravados. Um trigger temporário força falha na restauração HTTP e a transação mantém os ajustes. A nova tentativa restaura as 23 linhas padrão e preserva a linha customizada.

## Validação local

| Verificação | Resultado |
| --- | --- |
| OpenAPI e HTTP focais | Sete testes aprovados, incluindo cinco cenários e o agrupador |
| Lint dos quatro arquivos TypeScript da API | Aprovado com zero avisos |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes com 879 testes e seis testes do gerador Prisma aprovados |
| `pnpm --filter ./apps/api run test:dre` | Cinco suítes Jest com 19 testes e 12 testes de integração SQL aprovados |
| `pnpm --filter ./apps/web run test:resultado-diario` | Formulário, seletor de contas e tabela aprovados no navegador |
| `pnpm docs:generate` e `pnpm validate:foundation` | 112 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm test:contracts` | 23 testes OpenAPI e 248 HTTP aprovados, sem skips |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados. Portal com 23 contratos e 155 operações |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados. O build padrão exclui o portal e as referências |

O lint geral manteve 27 avisos fora dos arquivos alterados. Os logs locais ficam em `.temp/pdt-connect-local`, ignorada pelo Git.

## Limites

O ensaio executa o módulo de seed do Resultado Diário diretamente no banco descartável. O navegador usa dados sintéticos e as consultas ERP do contrato usam a estrutura mínima da fixture. A suíte de apuração exerce exceções e persistência por testes próprios. A prova da restauração é sequencial. [Fluxo de apuração](../features/daily-result.md#efeito-na-apuração) · [Plano](../implementation-plan.md#próximos-incrementos-de-documentação)
