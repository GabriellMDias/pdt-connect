# Consultas administrativas do PDT Display — 2026-11-16

Rodada a partir de `bb31e8d` na `main`, com Node 24.13.0 e pnpm 10.34.9. A listagem e o detalhe administrativo passam a ter OpenAPI derivado do controller. O schema reaproveita o modelo de configuração do Display e descreve os dados da última telemetria com nulabilidade e strings decimais para bytes. São 55 operações verificadas nos sete OpenAPI parciais. [Contrato](../api/display-admin.md)

O ensaio usa PostgreSQL 16 descartável, vínculo real e o cliente HTTP da TV para enviar heartbeat. A leitura usa o cliente HTTP da Web com a origem redirecionada a loopback. Verifica acesso de operador, independência da permissão de consulta, alcance global, parâmetros e defaults, telemetria preenchida, ausência de segredos, classificação de conexão, faixas de armazenamento e desvínculo. Compara as linhas no banco antes e depois das leituras.

| Verificação | Resultado local |
| --- | --- |
| `pnpm docs:generate` | 96 artefatos gerados, com 115 resumos `ApiOperation` nas 364 rotas |
| `pnpm test:contracts` | Sete testes de exportação e 96 testes HTTP aprovados, incluindo quatro cenários novos de diagnóstico |
| `pnpm build:api`, lint dos arquivos alterados e `pnpm test:api --runInBand display-admin.controller display.service` | Build e lint aprovados. 32 testes aprovados em duas suítes |
| `pnpm validate:foundation` | Aprovado em 63 segundos, com 96 artefatos, links, 11 testes de documentação e sete de política |
| `pnpm validate:web` | Aprovado em 146 segundos, com build e 108 testes. Aviso de hook preexistente |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados, incluindo leitura do OpenAPI de diagnóstico no navegador |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados, incluindo o isolamento das referências no build do produto |

Na execução focal inicial, a verificação da linha persistida usou a chave errada no Prisma. A correção para `deviceId` foi validada pela suíte completa. A comparação da AST confirmou que rotas, handlers, argumentos, guards e permissões coincidem com a revisão de partida.

O alcance da prova vai da API aos clientes HTTP. A medição de telemetria em Android TV e a renderização da tela administrativa dependem dos testes dos respectivos aplicativos.
