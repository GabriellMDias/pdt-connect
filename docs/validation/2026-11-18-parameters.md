# Contrato de parâmetros da aplicação — 2026-11-18

Rodada a partir de `81aeb9a` na `main`, com Node 24.13.0 e pnpm 10.34.9. O [contrato canônico](../api/parameters.md) liga as três rotas à resolução global/loja, tipos, escrita e máscara dos segredos reconhecidos. A alteração acrescenta metadados Swagger e exportação isolada; mantém serviços, guards, validadores, payloads, migrations e consumidores existentes.

Os onze cenários usam JWT, guards, serviço, Prisma e PostgreSQL 16 reais, com migrations versionadas e role de runtime sem DDL. Conferem autenticação/acesso, ausência, fallback/query, tipos JSON/BOOL/INT/DECIMAL, validação/normalização, escopo/upsert, máscara preservada, JSON legado inválido, falha SQL/retry e exclusão de loja que mantém tenantKey. O helper cria e remove seu contêiner exclusivo, sem ler `.env` ou aceitar URL externa. O Docker Desktop local foi iniciado porque o engine estava parado.

O dicionário foi revisado nas fontes de `ParameterDefinition`, `ParameterGroup` e `ParameterValue`: tipo textual bruto, grupo opcional, chave obrigatória de escopo, limites de coerência física e semântica do vínculo de loja após SET NULL. A classificação de valores permanece `RESTRICTED`; não foram incluídos valores de parâmetros reais.

O primeiro ensaio recusou corretamente o schema que combinava enum de origem com `nullable`: o enum ainda excluía null. A origem anulável da listagem passou a usar uma composição explícita de valor ou null no OpenAPI 3.0, sem relaxar as origens da consulta individual. O teste de exportação aceita todos os formatos JSON e recusa campos obrigatórios ausentes e tipos de entrada incorretos.

## Validação local

| Verificação | Resultado local |
| --- | --- |
| Exportação e HTTP focais de parâmetros | 13 testes aprovados: exportação, onze cenários e agrupador HTTP, sem skips |
| Lint focal do controller, DTO e entidades | Aprovado sem avisos |
| `pnpm test:contracts` | 14 testes de exportação e 184 testes na suíte HTTP aprovados, sem skips |
| `pnpm validate:api` | Build, lint sem erros, 127 suítes/879 testes unitários e seis testes do gerador Prisma aprovados |
| `pnpm validate:web` | Build, lint sem erros, tipos dos exemplos e 108 testes aprovados |
| `pnpm docs:generate` e `pnpm validate:foundation` | 103 artefatos, links, 11 testes de documentação e sete de política aprovados |
| `pnpm --filter ./apps/web run test:documentation` | Cinco testes aprovados; novo contrato e índice com 14 contratos/95 operações conferidos |
| `pnpm --filter ./apps/web run test:documentation:build` | Três testes aprovados; referências fora do produto e imports internos bloqueados |

O lint geral da API mantém 27 avisos fora dos arquivos alterados. A Web mantém o aviso preexistente de dependência de `useCallback`, e o build mantém o aviso de tamanho dos chunks Vite. Os guias passaram na checagem de links e no `git diff --check`. A [H-09](../human-actions.md#h-09) inclui a definição do alcance administrativo dos parâmetros por loja.

## Limites

A proteção de segredo reconhece dois códigos e não representa criptografia ou classificação automática. A API não restringe o alcance da loja pela concessão administrativa, nem valida DECIMAL como número. INT usa a precisão de Number, e a consulta usa conversão permissiva de storeId. A evolução desses contratos e o tratamento de dados históricos ficam no plano; nenhum endurecimento funcional foi aplicado nesta rodada.

Os testes não executam jornada Web, chamadas de e-mail/clima/ERP, concorrência entre escritores, seed em base instalada ou mudanças de produção. Mobile, Display, dependências, CI e implantação permanecem fora da alteração.
