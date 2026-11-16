# Configuração do PDT Display — 2026-11-16

Rodada sobre `b7976f4`, diretamente na `main`. Acrescenta metadados Swagger da consulta de configuração e sete cenários HTTP com PostgreSQL 16 e cliente real da TV. O OpenAPI parcial foi ampliado de três para quatro operações e renomeado para `display-device.openapi.json`; a geração remove o arquivo antigo e atualiza o manifesto. Serviços, guards, validadores de entrada, bancos, frameworks e comportamento dos aplicativos foram preservados. [Referência Orion, revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/architecture/testing-strategy.md)

| Cenário | Resultado observado |
| --- | --- |
| Identidade e resposta | Ausência de credencial, JWT de operador e token inválido recusados. Query com outra tela continua retornando o cadastro autorizado. Resposta restrita aos campos da configuração e atualização de presença sem divulgar credenciais. O cliente recusa ID lógico divergente. |
| Edição e consumo | Normalização de nome, UF e cidade, conversão de números, descarte de campos extras, fallback do nome da loja e flags/tempos recebidos pelo cliente real. Loja inativa existente aceita conforme o serviço atual. Leituras repetidas preservam revisões e data do cadastro. |
| Validação e permissões | DTO, concessão insuficiente, loja inexistente, localização parcial ou UF/código divergentes recusados sem mutação do cadastro; ID lógico inexistente retorna `404`. |
| Revisão obsoleta e concorrência | Revisão antiga retorna conflito. Duas edições chegam ao lock da mesma linha; depois da liberação, uma vence, outra recebe `409` e as revisões avançam uma vez, com os campos da edição vencedora. |
| Localização e playlists | Fuso do oeste do Amazonas enviado como `America/Eirunepe`. Limpeza de localização recusada enquanto há playlist associada. Após removê-la, opcionais omitidos são limpos para `null`. |
| Metadados de loja | Renomear a loja altera o payload de configuração sem alterar a revisão nem `updatedAt` do Display. |
| Revogação entre guard e serviço | Uma transação da fixture mantém a revogação sem commit enquanto o guard lê a credencial anterior. A atualização condicional do serviço é observada bloqueada na linha. Após o commit, a consulta retorna `401`; a credencial antiga também é recusada pelo cliente. |

O teste aplica migrations versionadas em infraestrutura descartável e usa login, guards, serviço e Prisma reais, com runtime sem DDL. A conexão administradora da fixture mantém as barreiras e injeta a revogação sintética; essa injeção não é uma prova de todos os entrelaçamentos HTTP de unlink. Os testes aguardam os pedidos pendentes e liberam transações em `finally`. [Suíte](../../apps/api/test/display-configuration.http.cjs)

As respostas de `GET /api/displays/configuration` são verificadas contra o schema exportado, incluindo o corpo retornado por `getDisplayConfiguration` do cliente da TV. A composição compartilhada mantém a ordem dos controllers e substitui somente providers de clima/release fora desse fluxo. No cliente, somente `ENV.API_URL` aponta para loopback. Os efeitos do PATCH administrativo são conferidos por assertions HTTP e SQL; seu schema completo de diagnóstico segue fora do OpenAPI parcial.

O [teste da exportação](../../apps/api/test/display-device-openapi.test.cjs) impede conexões/listeners e confere determinismo, autenticação, nulls, referências de loja e rejeição de objetos incompletos, revisão não positiva, tipo incorreto e tema inválido. São quatro contratos parciais, 30 operações e 90 resumos entre 364 rotas no inventário desta revisão.

## Validação local

Com Node 24.13.0 e pnpm 10.34.9:

| Comando | Resultado |
| --- | --- |
| `pnpm docs:generate` | 92 artefatos gerados, com substituição da referência antiga do Display. |
| `pnpm validate:foundation` | 92 artefatos, links/âncoras, 11 testes de documentação e seis de política aprovados em 50 s. |
| `pnpm validate:integration` | Dez checks aprovados em 361 s; quatro testes de exportação e 47 testes HTTP, contando os agrupadores. |
| `pnpm run build:api` | Aprovado. |
| `pnpm --filter ./apps/api exec eslint src/display/display.controller.ts src/display/entities/display-configuration.entity.ts` | Aprovado sem correções automáticas. |
| `pnpm --filter ./apps/api exec node --test test/display-device-openapi.test.cjs` | Exportação e schemas aprovados sem conexões/listeners. |
| `pnpm --filter ./apps/api exec node --test test/display-configuration.http.cjs test/display-pairing.http.cjs` | Sete cenários de configuração e oito de pareamento aprovados; 17 testes contando os agrupadores. |

Após fixar também as configurações de TTL/janela da fixture, os sete cenários de configuração passaram novamente. A suíte não depende desses valores no ambiente da máquina.

A integração também aprovou os 24 cenários Mobile, recuperação de backup, upgrade desde `v1.1.2`, paridade PostgreSQL de 125 tabelas/1.362 colunas e navegador para Dicionário, exemplos UI, arquivos, backup e Report Builder. Nenhum teste dos contratos ou HTTP foi ignorado. As fixtures descartáveis foram encerradas.

O diagnóstico `pnpm --filter ./apps/api run test --runInBand --detectOpenHandles display.service display-admin.controller display-heartbeat` aprovou 33 testes em três arquivos e terminou com código zero, sem apontar handles nem repetir o aviso de encerramento. Isso não identifica a causa do aviso anterior nem comprova sua eliminação em outras seleções/cargas. A pendência continua no plano; não foram usados `forceExit`, skips ou alterações no runner para ocultá-la.

## Limites e continuidade

O ensaio cobre o servidor e o parser/cliente HTTP existente. O tratamento de snapshots no hook React foi revisado no código, incluindo payload alterado na mesma revisão; SecureStore, persistência durante encerramento do app, reconexão nativa e exibição continuam no [roteiro de TV](../api/display-configuration.md#consumo-e-compatibilidade-da-tv) e na H-03. Os cenários de cache/programação têm sua [prova própria](../applications/display/content-continuity.md).

Não houve deploy, acesso a dados reais, modificação de produção, dependências ou workflows. A execução remota continua pendente na [H-01](../human-actions.md#h-01). [Contrato canônico](../api/display-configuration.md) · [Plano](../implementation-plan.md)
