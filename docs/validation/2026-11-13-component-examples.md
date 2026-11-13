# Exemplos verificáveis de componentes — 2026-11-13

Rodada sobre `5cce162`, diretamente na `main`. Escopo: seis consumidores sintéticos de componentes Web existentes, geração da documentação a partir dessas fontes e validação reproduzível. Não há mudança de funcionalidade, interface do produto, schema ou implantação. esbuild 0.25.6 já era dependência direta da Web e foi mantido; Puppeteer 24.0.0, já resolvido no lockfile pela API, passa também a dependência direta de desenvolvimento da Web, sem atualização de versão ou troca de framework.

## Verificação local

- `pnpm install --frozen-lockfile`: aprovado para os cinco projetos do workspace em 24,8 segundos, com resolução congelada. O lockfile muda apenas três linhas no importer Web, referenciando o Puppeteer já existente, sem alterar snapshots transitivos. `PUPPETEER_SKIP_DOWNLOAD=true` reutilizou o browser local; não é configuração de produção.
- `pnpm test:components`: aprovado após a instalação congelada, com tipos dos seis exemplos/host e sete cenários de navegador (o runner contabiliza oito testes com o agrupador), sem skips.
- `pnpm validate:web`: aprovado em 103 segundos, incluindo lint, build, tipos dos exemplos e 108 testes existentes. Mantidos um aviso de hook e o aviso de tamanho de chunks Vite; nenhum erro de lint foi tolerado e nenhum teste foi removido.
- `pnpm docs:generate`: 90 artefatos gerados. `pnpm validate:foundation`: aprovado em 35 segundos, com referências/links, 11 testes de documentação (incluindo dois novos) e seis testes de política.
- Os testes do validador conferem fonte canônica, snippets legados, caminhos inválidos, cliente não suportado, export ausente e associação ao componente proprietário.
- Inspeção do JavaScript produzido no build Web: sem o marcador do host e os rótulos sintéticos dos exemplos. Não há mudanças em `apps/web/src`, API, Mobile, Display, banco, Docker ou workflows de implantação.

## Alcance

Exemplos exercitam button, input, select, WorkspaceDialog, ContentLoader e SimpleTable. O catálogo descreve os estados e limites reais: dependência do select em Router, nomes acessíveis fornecidos pelo consumidor para labels visuais, fechamento condicionado por busy/nestedDialog e estado de falha da tabela mantido pela feature.

Puppeteer monta as fontes por registro explícito, sem interpretar metadados como código. React/MUI e CSS são reais, com assets locais/embutidos. Cada cenário usa página nova e rejeita requests externos/API. A geração lê somente fonte/AST, normaliza finais de linha e não inicia aplicações.

Não certifica leitor de tela, contraste, toda a acessibilidade do produto, diálogo filho real, tabelas remotas/virtualizadas/exportação, aparelhos ou fluxos de negócio. Exemplos dos demais componentes e clientes continuam no plano. O Markdown permanece estático e não foi criado portal. Não houve push, CI remota, deploy ou acesso a produção. [Formato e comandos](../components/README.md#exemplos-verificáveis) · [Plano](../implementation-plan.md)
