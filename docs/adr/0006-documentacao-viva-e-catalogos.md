# ADR 0006 — Consolidar documentação e gerar referências verificáveis

**Estado** Aceita · substitui a decisão de manter caminhos em `guides/` do ADR 0004.

**Data** 2026-11-12

## Contexto

O mantenedor solicitou consolidar os guias em `docs`, documentar todas as tabelas e os componentes existentes e continuar a documentação viva. O dicionário do produto já preserva curadoria e referências usadas por relatórios. Inicializar a API para documentar contratos poderia executar jobs e bootstrap de integrações.

## Decisão

Mover os guias e contratos Mobile para `docs`, corrigir links e identificar propostas/auditorias antigas como história. Manter README e AGENTS como entradas curtas junto ao código. Usar uma fonte por assunto, com responsabilidade por área e sem duplicar o conteúdo em um portal.

Reaproveitar o generator DMMF do dicionário para exportar a estrutura lógica de engenharia, mantendo intacto o manifesto consumido pelo produto. Metadados de significado, classificação e ausência ficam junto aos schemas dos apps. A estrutura física é reconstruída em bancos em memória a partir das migrations e do bootstrap/inicializador reais. Não usar dados ou conexões de ambientes existentes. O catálogo cobre o banco próprio, tabelas auxiliares criadas pelo PDT e os SQLite; tabelas nativas do ERP permanecem fora dessa propriedade.

Derivar inventários de rotas/DTOs e contratos UI pela AST TypeScript. Metadados UI registram finalidade, escopo, dono, estados, acessibilidade e exemplos sintéticos. Verificar completude, exports, alterações de referência e links com comandos locais. A ferramenta usa Node 24 e dependências já existentes; não altera o runtime de produção.

## Consequências

Toda tabela/coluna do PDT precisa de documentação na mesma mudança que a cria. Não há alteração no DDL de produto, na sincronização administrativa, na UI nem nos endpoints. Referências são versionadas e revisadas pelo diff; geração não certifica implantação nem substitui validação no PostgreSQL 16 ou testes HTTP/aparelho.

O inventário estático torna lacunas de anotações Swagger visíveis; não promete um OpenAPI completo. Portal, exemplos executáveis, hospedagem e CI seguem o plano de fases e dependem de seus critérios próprios. Um gerador que inicializasse AppModule ou consultasse um banco existente foi descartado pelo risco de efeitos colaterais e falta de reprodutibilidade.

Referência de princípios: [Orion na revisão 6fe8aa8](https://github.com/GabriellMDias/Orion/tree/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75), especialmente documentação de schema, catálogo de componentes e documentação viva. Adaptação ao PDT, sem importar o stack Orion.
