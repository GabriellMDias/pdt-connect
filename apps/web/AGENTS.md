# Instruções da Web

A Web usa React, Vite, React Router e Material UI. Consulte a [estrutura do app](README.md).

- Procure equivalentes em `src/components/` e na feature antes de criar componentes. Use o [GridForm](../../guides/GridForm-Guide.md) nos CRUDs que seguem esse padrão e consulte o [padrão visual de tabelas](../../guides/tabelas-pdt-connect.md) quando aplicável.
- Preserve o tema, o layout e os estados de carregamento, erro e vazio. Mantenha navegação e controle de visibilidade nas rotas e nos componentes existentes. A API continua responsável pela autorização e pelas regras de negócio.
- Siga o cliente HTTP da feature e preserve o contrato de mesma origem em `/api` com o proxy do Vite no desenvolvimento. Mantenha segredos no backend.
- Rode `pnpm run lint:web`, `pnpm run build:web` e os testes da feature com o filtro `./apps/web`. Para mudanças de interface, verifique no navegador o fluxo alterado e seus estados relevantes, incluindo permissões quando aplicável. [Manifesto](package.json)
