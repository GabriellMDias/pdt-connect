# Instruções da Web

A Web usa React, Vite, React Router e Material UI. Consulte a [estrutura do app](README.md).

- Procure equivalentes em `src/components/` e na feature antes de criar componentes. Use o [GridForm](../../docs/components/grid-form.md) nos CRUDs que seguem esse padrão e consulte o [padrão visual de tabelas](../../docs/components/tables.md) quando aplicável.
- No GridForm, mantenha callbacks de dados estáveis, passe a chave ao `onSubmit` de edição e aplique `submitting`/`maySubmit` no formulário. Preserve o foco inicial em Cancelar, o bloqueio até o fim da exclusão/recarga e a revalidação do gate ao confirmar. Teste falha e retry sem repetir efeitos. [Guia](../../docs/components/grid-form.md)
- Preserve o tema, o layout e os estados de carregamento, erro e vazio. Mantenha navegação e controle de visibilidade nas rotas e nos componentes existentes. A API continua responsável pela autorização e pelas regras de negócio.
- Siga o cliente HTTP da feature e preserve o contrato de mesma origem em `/api` com o proxy do Vite no desenvolvimento. Mantenha segredos no backend.
- Reuse `StoreSelect` e `StoreMultiSelect` para filtros de lojas. Confira os defaults de URL, a seleção de inativas e a recuperação de carga no [contrato de lojas](../../docs/api/stores.md#seletores-web). As opções do seletor não substituem a autorização do endpoint de negócio.
- Ao compor `MultiSelect`, preserve os tipos emitidos e a diferença entre lotes locais e remotos. O consumidor coordena busca/páginas e evita chamadas concorrentes. Confira os limites de teclado/foco no [guia](../../docs/components/multi-select.md).
- Rode `pnpm run lint:web`, `pnpm run build:web` e os testes da feature com o filtro `./apps/web`. Para mudanças de interface, verifique no navegador o fluxo alterado e seus estados relevantes, incluindo permissões quando aplicável. [Manifesto](package.json)

- Ao mudar contratos ou persistência, atualize a [documentação viva](../../docs/living-documentation.md) e rode `pnpm docs:generate` e `pnpm docs:check` na raiz com Node 24. Revise `components.docs.json` ao criar, remover ou alterar exports de componentes compartilhados; registre propósito, estados e acessibilidade.
- Mantenha exemplos sintéticos em `test/components/*.example.tsx`, referenciados por `source`/`export` nos metadados. Registre o export em `test/components.fixture.tsx`, montagem compartilhada pelos testes e pelo portal. Rode `pnpm test:components` e verifique a demonstração no portal. Preserve a execução isolada, sem API e fora das rotas do produto. [Formato](../../docs/components/README.md#exemplos-verificáveis)
- Use `pnpm docs:serve` para o portal interno em loopback. Mantenha a entrada em `src/documentation/` e os guias em `docs/`. Ao alterar o portal, rode `test:documentation` e `test:documentation:build` com o filtro Web. Esses checks também integram a validação canônica de integração. [Guia](../../docs/living-documentation.md#portal-local)

- Para jornadas da feature com backend real, reuse o harness descartável e o cliente HTTP existente. `pnpm test:journey:dictionary` na raiz exercita os componentes do Dicionário com CSS real e banco efêmero. Preserve cliques, foco e hit-testing; não crie respostas simuladas para contornar falhas do contrato. [Limites do teste](../../docs/testing.md)
