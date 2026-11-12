# PDT Connect Web

Interface de administração, operação e análise do PDT Connect. Usa React, TypeScript, Vite, React Router e Material UI.

- `src/routes/` registra a navegação e as rotas protegidas.
- `src/pages/` e `src/features/` mantêm os fluxos do produto.
- `src/components/` reúne componentes reutilizáveis de layout, formulário e tabela. Consulte o [GridForm](../../guides/GridForm-Guide.md) e o [padrão de tabelas](../../guides/tabelas-pdt-connect.md).
- `src/services/` mantém integrações com a API, acessada em `/api` na mesma origem.

Após [preparar a API local](../../docs/development.md#preparar-o-ambiente), inicie a Web com `pnpm run dev:web` na raiz. O Vite encaminha `/api` para `http://localhost:4495`. O build `pnpm run build:web` gera `apps/web/dist`, servido pela API.

Para alterar uma feature, consulte as [instruções da Web](AGENTS.md), os [guias da área](../../guides/README.md) e os [checks existentes](../../docs/development.md#validação).
