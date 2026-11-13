# Instruções da API

A API usa módulos NestJS em `src/`, Prisma para o PostgreSQL próprio e adapters PostgreSQL para integrações. Consulte as [fronteiras de dados](../../docs/architecture.md#dados-e-integrações).

- Encontre o módulo que já é dono da regra. Mantenha validação de entrada nos DTOs, autorização nos guards e serviços pertinentes, e transações e efeitos externos nos fluxos que os coordenam. Preserve os contratos HTTP e o escopo de usuário, loja ou dispositivo.
- Para alterações persistentes, revise o [schema Prisma](prisma/schema.prisma), a [história de migrations](prisma/migrations) e os [seeds](prisma/seed). Acrescente migrations para mudanças físicas no banco próprio e preserve migrations já distribuídas. Confira se a mudança precisa de anotação para o [Dicionário de Dados](../../docs/database/data-dictionary.md).
- Reuse as integrações e os serviços de negócio existentes para operações no VRMaster. Confira atomicidade, deduplicação e recibos quando houver retry ou gravação em mais de um sistema.
- Mantenha exemplos e logs livres de credenciais e dados sensíveis. Revise os efeitos em Swagger, nos clientes e nas permissões quando alterar endpoints.
- Use `pnpm run build:api` e `pnpm run test:api --runInBand` na raiz. Acrescente um filtro Jest para o domínio afetado. Para testes PostgreSQL, confira as variáveis e o banco descartável exigidos pelo teste. O script `lint` aplica correções, então use a [invocação sem escrita](../../docs/development.md#validação) para revisar.

- Ao mudar contratos ou persistência, atualize a [documentação viva](../../docs/living-documentation.md) e rode `pnpm docs:generate` e `pnpm docs:check` na raiz com Node 24. Toda tabela/coluna requer metadados em `prisma/documentation/`; preserve a curadoria do dicionário do produto.

- Para contratos HTTP, use DTOs/decorators Swagger e os testes reais do domínio. `pnpm test:contracts` valida Dicionário e administração Mobile com PostgreSQL descartável; mantenha seus OpenAPI gerados. Reuse a exportação isolada em `scripts/controller-openapi.cjs`, o bootstrap `src/http/configure-http.ts` e os helpers de autenticação/schema em `test/support/`. Não inicialize AppModule com `.env` para um smoke genérico. Teste efeitos, status HTTP, nulls, permissões e escopo reais; um decorator isolado não prova a ordem dos pipes. [Estratégia](../../docs/testing.md)
