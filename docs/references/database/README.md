# Referência dos bancos

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

Estrutura reconstruída exclusivamente em memória: migrations PostgreSQL em PGlite, bootstrap auxiliar com executor isolado e migrations/inicializadores SQLite reais. Não consulta ambientes existentes nem lê registros de negócio. `_prisma_migrations` e tabelas internas `sqlite_*` são controle dos motores e ficam fora do catálogo funcional. Não é evidência de migrations aplicadas em produção.

Cobertura: **125 tabelas**, **1362 colunas**, **45 enums PostgreSQL**. Mobile até migration **39**.

| Domínio | Tabelas | Colunas |
| --- | ---: | ---: |
| [analysis](analysis.md) | 13 | 128 |
| [automation](automation.md) | 4 | 61 |
| [configuration](configuration.md) | 6 | 45 |
| [dashboards](dashboards.md) | 6 | 61 |
| [dictionary](dictionary.md) | 3 | 46 |
| [display](display.md) | 11 | 191 |
| [display-cache](display-cache.md) | 5 | 47 |
| [finance](finance.md) | 16 | 136 |
| [identity](identity.md) | 8 | 72 |
| [integration](integration.md) | 4 | 28 |
| [mobile](mobile.md) | 40 | 449 |
| [okr](okr.md) | 2 | 11 |
| [reports](reports.md) | 7 | 87 |

[Como manter significado, classificação e cobertura](../../database/README.md) · [Enums e valores](enums.md) · [Estrutura em JSON](schema.json)
