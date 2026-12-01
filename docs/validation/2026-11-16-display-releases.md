# Contrato de releases do PDT Display — 2026-11-16

Rodada a partir de `301352b` na `main`, com Node 24.13.0 e pnpm 10.34.9. O sexto OpenAPI parcial reúne nove operações do canal Display e eleva a cobertura dos contratos para 52 operações. Metadados de publicação, download e consulta autenticada ficam junto aos controllers e DTOs existentes. A geração isolada produziu 95 artefatos, com 112 resumos `ApiOperation` em 364 rotas.

| Verificação | Resultado local |
| --- | --- |
| `pnpm test:contracts` | Seis testes de exportação OpenAPI e 84 testes HTTP aprovados, sem skips |
| `pnpm docs:generate` | 95 artefatos gerados a partir das fontes |
| `pnpm validate:api` | Aprovado em 467 segundos, com build, lint, 127 suítes e 879 testes unitários, além de seis testes do gerador Prisma |
| `pnpm validate:foundation` | Aprovado em 38 segundos, com referências, links, 11 testes de documentação e sete de política |
| `pnpm validate:web` | Aprovado em 130 segundos, com lint, build, tipos dos exemplos e 108 testes locais |
| `pnpm validate:display` | Aprovado em 19 segundos, com typecheck, 106 testes do app, quatro de continuidade e três dos scripts de release |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes de navegador aprovados, incluindo navegação até o contrato e exibição do multipart com permissão de publicação |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados, incluindo isolamento do portal e de suas referências no build de produto |

Os oito cenários novos exercitam concessões independentes, separação entre Mobile e Display, rascunho, upload/publicação, rollback e limpeza do arquivo final após falha SQL, seleção do maior build publicado e exclusão. Os downloads foram verificados por bytes, MIME, hash, nome do anexo, tamanho, `Range`, `ETag`, `304` e cache. O cliente HTTP real da TV consultou a API em loopback, validou metadados e bytes e recebeu `401` após o desvínculo.

A primeira tentativa do teste focal encontrou o Docker local desligado. Após iniciar o Docker Desktop, o teste focal passou e a suíte completa confirmou os cenários no PostgreSQL 16 e na pasta descartáveis. Os testes usam nomes, registros e arquivos sintéticos.

Dois envios com DTO inválido deixaram arquivos temporários, sem cadastro no banco. O estado observado está documentado para avaliação com a concorrência entre builds distintos e a limpeza de disco. A fixture exercita formato aceito pelo servidor e valida tamanho/hash no cliente. Assinatura Android, compatibilidade de instalação e retomada da reprodução ficam na homologação H-03. [Contrato](../api/display-releases.md) · [Plano](../implementation-plan.md) · [H-03](../human-actions.md#h-03)

A comparação da AST com a revisão inicial confirmou a preservação dos handlers, parâmetros, autorização, configuração Multer e validação dos DTOs. A revisão do guia operacional corrige a raiz efetiva de armazenamento e esclarece a seleção do maior build publicado pela TV.

Os perfis preservaram os avisos anteriores de lint e tamanho de chunks. O ambiente descartável foi encerrado ao fim dos testes.
