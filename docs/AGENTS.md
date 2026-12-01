# Manutenção da documentação

- `docs/README.md` é a entrada; `catalog.md` liga assuntos e responsáveis. Mantenha uma orientação canônica por assunto. Atualize links ao mover conteúdo e preserve evidências históricas identificadas como tal.
- Referências em `references/` são geradas: edite as fontes e os metadados indicados em [Documentação viva](living-documentation.md), execute `pnpm docs:generate` e valide com `pnpm docs:check` e `pnpm docs:test` usando Node.js 24.
- Toda tabela e coluna mantida pelo PDT precisa de significado, classificação e semântica de ausência quando aceitar NULL. A geração reconstrói bancos em memória; não use um banco existente para completar referências. Não inclua registros ou valores de parâmetros reais.
- Componentes compartilhados exigem entrada no `components.docs.json` do app, com exports reais, orientação, estados e acessibilidade. Composições privadas ficam com a feature; documente decisões de reuso no guia da área.
- Para exemplos tipados, referencie a fonte `test/components/*.example.tsx` pelo par `source`/`export`, sem copiar o código. O gerador não executa exemplos. Rode `pnpm test:components` ao alterar os exemplos Web e mantenha explícito o que foi verificado. [Formato e limites](components/README.md#exemplos-verificáveis)
- Rotas e DTOs vêm da AST TypeScript. Documente regras, permissões e comportamento nos contratos do domínio; não trate tipos inferidos ou decorators isolados como garantia de comportamento HTTP.
- Use ADR para decisão duradoura e o plano para trabalho restante. Ações humanas registram dependências reais; não duplique tarefas de implementação nelas. Portal, CI e publicação seguem suas etapas próprias.
