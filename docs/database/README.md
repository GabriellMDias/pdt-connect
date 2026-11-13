# Dados: estrutura e significado

O [catálogo gerado](../references/database/README.md) documenta todas as tabelas e colunas mantidas pelo PDT: PostgreSQL próprio, schema auxiliar `pdtconnect` no banco da integração, SQLite Mobile e SQLite Display. Cada tabela informa dono, finalidade, ciclo de vida, classificação e estrutura física resultante. Enums, FKs, CHECKs e índices vêm dos motores de banco, sem reconstruir SQL com regex.

O [Dicionário de Dados do produto](data-dictionary.md) continua responsável pela introspecção, curadoria administrativa e consumo por relatórios/dashboards. O catálogo de engenharia complementa esse recurso e preserva sua curadoria. Não inclui dados reais nem tabelas nativas de terceiros.

## Alterar uma tabela

1. Revise o serviço proprietário e os clientes instalados. Para PostgreSQL próprio, acrescente migration Prisma; para Mobile, acrescente migration SQLite. Preserve as migrations distribuídas e as regras de bootstrap/cache dos demais bancos.
2. Atualize os metadados semânticos: API em `apps/api/prisma/documentation/<domínio>.json`; tabelas auxiliares em `integration.json`; Mobile em `apps/mobile/src/database/documentation.json`; Display em `apps/pdt-display/src/content/database.documentation.json`.
3. Documente a finalidade de cada coluna, a classificação e o significado da ausência em campos nullable. Inclua unidades na descrição de quantidades, percentuais, valores, tamanhos e durações; não invente unidade onde o contrato da origem não a fixa. Referencie o serviço que decide conversões.
4. Atualize `enums.json` se adicionar ou remover valores de enum PostgreSQL. As descrições existentes em anotações `@dictionary.description` de `Store` são reutilizadas por `descriptionFromPrisma`, sem uma cópia concorrente.
5. Rode `pnpm docs:generate`, revise o diff e valide com `pnpm docs:check` e os testes do domínio. Consulte [os comandos e limites](../living-documentation.md).

`INTERNAL` identifica configuração e dados operacionais internos; `PERSONAL`, dados de pessoas; `RESTRICTED`, material de autenticação ou conteúdo técnico que pode carregar segredos/dados sensíveis. São classificações de engenharia, não concessões de acesso. A proteção conservadora do dicionário administrativo, a autorização da API e as roles das fontes continuam obrigatórias.

Defaults na referência são **defaults físicos**; funções executadas pelo Prisma, como `uuid()` e `@updatedAt`, permanecem no schema e não devem ser confundidas com defaults do PostgreSQL. IDs de ERP, eventos, instalações e PKs locais têm papéis diferentes. Não use uma PK local como substituta da identidade idempotente de um evento.

Alterações em banco existente pedem diagnóstico próprio, com destino confirmado e consultas de catálogo read-only. Não execute a geração de documentação contra uma conexão de produção.
