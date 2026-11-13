# Validação reproduzível

Teste a fronteira que pode revelar o defeito: regras puras nos testes locais, integridade/transações no PostgreSQL real, rotas/validação/permissões no HTTP e interação nos componentes reais do navegador. A estratégia adapta os princípios de teste do Orion aos runners existentes do PDT: Jest, Node Test Runner e Puppeteer.

A entrada geral agora é `pnpm validate`, com [perfis de CI reproduzíveis](ci.md). Os comandos especializados abaixo continuam disponíveis.

## Comandos na raiz

Após `pnpm install --frozen-lockfile`, use Node 24 para as ferramentas abaixo. Docker deve estar disponível para contratos HTTP e jornada. Chromium é o binário administrado pelo Puppeteer já usado nos testes Web; se ausente, a jornada falha com o pré-requisito correspondente.

| Comando | Evidência |
| --- | --- |
| `pnpm test:api --runInBand` | Suíte unitária existente da API, sem iniciar o AppModule |
| `pnpm test:contracts` | Exportação OpenAPI determinística do Dicionário + requisições HTTP reais com respostas verificadas por JSON Schema |
| `pnpm test:journey:dictionary` | Jornada dos componentes React/MUI reais, CSS PDT, login na API, importação, curadoria e atualização no PostgreSQL |
| `pnpm docs:check` e `pnpm docs:test` | Referências atualizadas, completude, exports, contratos declarados e navegação |
| `pnpm docs:postgres16` | Comparação do catálogo físico com PostgreSQL 16 descartável |

## Infraestrutura descartável

`scripts/testing/postgres.cjs` cria um contêiner PostgreSQL 16 exclusivo, com nome e credencial aleatórios, porta aleatória em `127.0.0.1` e banco `pdt_test_<uuid>`. Não recebe URLs externas nem lê `.env`. A identidade do banco é conferida antes do uso. Apenas o ID do contêiner criado pelo processo é removido no `finally`.

Os testes HTTP e a jornada executam **`prisma migrate deploy` sobre as migrations versionadas**, usando `prisma.disposable.config.ts`. A API usa uma role de runtime sem privilégios de DDL; os adapters de introspecção usam outra role, somente leitura, com verificação obrigatória de privilégios. Usuários, concessões, tabelas externas e registros são sintéticos. Todas as variáveis de conexão/JWT usadas pela aplicação são selecionadas pela fixture e restauradas ao terminar. Não há acesso ao VRMaster existente.

Os cenários não ficam silenciosamente ignorados quando Docker ou Chromium falta. Eles falham, preservando a distinção entre teste executado e pré-requisito ausente. Não usar o antigo padrão de carregar `.env` e iniciar AppModule para um teste genérico: seus hooks podem registrar jobs e acessar integrações reais.

## Primeiro fluxo protegido: Dicionário de Dados

- Autenticação por e-mail/senha e JWT reais, sem bypass do administrador; bloqueio de sessão inválida, usuário inativo e concessões insuficientes.
- Consulta versus manutenção, DTOs, conversão de filtros, identificadores permitidos, códigos HTTP existentes e serialização das respostas.
- Prévia sem escrita, importação child-first, FK composta, proteção de credenciais, conflito de importação duplicada e rejeição de campos inexistentes.
- Preservação de IDs e curadoria durante refresh, indisponibilidade/restauração de FK e reexecução da sincronização Prisma.
- Falha SQL induzida depois do início da gravação aninhada, rollback sem entidade parcial e retry bem-sucedido. A role de catálogo também rejeita escrita no próprio banco.
- No navegador, os componentes `IntrospectionImportModal` e `DataDictionaryEntityEditor`, o cliente HTTP e os controles compartilhados são os reais. O host de teste fornece sessão e montagem; o shell, a página de login e a navegação global ficam fora desta jornada de feature.

A jornada encaminha as requisições do Chromium por Node para seu servidor HTTP de loopback e este para a API real. Isso permite execução em Windows gerenciado onde o Chromium não alcança loopback diretamente. Os corpos das respostas vêm do servidor e do banco, sem respostas simuladas. A origem é restrita à fixture. A conexão TCP direta do Chromium não é objeto desta prova. Interações usam cliques reais e aguardam o alvo ficar desobstruído, inclusive durante transições e notificações.

Em falha de navegador, a captura fica em `.temp/dictionary-journey.png`, ignorada pelo Git e contendo apenas a fixture sintética. Não reaproveite esse harness com credenciais ou dados reais.

## Base e limites

A revisão de 2026-11-12 encontrou 12 testes antigos que apenas esperavam `toBeDefined()` e falhavam por providers Nest ausentes. Eles foram removidos como scaffolds sem cenários. O antigo E2E de `Hello World`, que inicializava o AppModule real, foi substituído pelos contratos isolados. Isso não acrescenta cobertura aos domínios dos scaffolds removidos: cadastros, rateio/comparativo e Sankhya ainda pedem cenários próprios conforme risco e mudanças.

A suíte remanescente possui **880 testes aprovados e 21 já ignorados**, sem novas exclusões ou skips nesta rodada. Os novos testes de contrato/HTTP e navegador são comandos separados. Ver [evidências da rodada](validation/2026-11-12-http-contracts.md).

Uma criação limpa de banco não comprova upgrade de todas as versões instaladas. Mobile, Display, assinatura de APK, recuperação de backup e integrações externas mantêm seus cenários e pré-requisitos próprios. A CI está preparada localmente, com execução remota pendente; portal e homologação em aparelhos continuam no [plano](implementation-plan.md).
