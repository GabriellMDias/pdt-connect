# Instruções do PDT Connect

Leia as instruções do app afetado antes de editar. Para mudanças entre apps, consulte todas as aplicáveis. Use o [índice de documentação](docs/README.md) para localizar o guia e o código que mantêm o assunto.

| Área | Instruções |
| --- | --- |
| API e banco principal | [apps/api/AGENTS.md](apps/api/AGENTS.md) |
| Web | [apps/web/AGENTS.md](apps/web/AGENTS.md) |
| PDT Mobile | [apps/mobile/AGENTS.md](apps/mobile/AGENTS.md) |
| PDT Display | [apps/pdt-display/AGENTS.md](apps/pdt-display/AGENTS.md) |
| Docker, armazenamento e releases | [Desenvolvimento e operação local](docs/development.md#docker-compose), [guias operacionais](docs/catalog.md) |

Em releases gerais, mantenha o canal do PDT Display inalterado. Publique uma atualização para as TVs somente em caso de extrema urgência, conforme a [política de publicação do Display](docs/operations/display-releases.md#quando-publicar).

- Desenvolva diretamente na `main` neste repositório. Verifique o status Git, leia a implementação e os testes próximos e preserve alterações locais. Faça mudanças pequenas por responsabilidade, seguindo a [arquitetura vigente](docs/architecture.md) e as [decisões registradas](docs/adr/README.md).
- Reuse serviços, contratos e componentes com a mesma responsabilidade. Preserve regras de negócio, permissões, identidade visual e compatibilidade com bancos e clientes já instalados. Valide entradas e permissões na API, inclusive escopo de loja quando aplicável.
- Use o pnpm fixado no manifesto da raiz e instale com `pnpm install --frozen-lockfile`. Declare dependências no app que as usa e mantenha o lockfile compartilhado. Faça modernizações em mudanças próprias, com benefício e compatibilidade verificáveis. [Estratégia](docs/implementation-plan.md)
- Use `pnpm validate` ou o perfil da área (`validate:api`, `validate:web`, `validate:mobile`, `validate:display`, `validate:foundation`, `validate:integration`). A CI usa o mesmo registro; Node de ferramentas está em `.node-version`. [Comandos e limites](docs/ci.md)
- Revise o diff e rode os [checks aplicáveis](docs/development.md#validação) em ambiente local isolado. Registre resultados, falhas e pré-requisitos ausentes na entrega da mudança.
- Toda documentação técnica fica em `docs/`. Consulte as [instruções de documentação](docs/AGENTS.md); referências geradas têm fontes e comandos próprios.
- Atualize o guia canônico quando mudar um contrato, comportamento ou procedimento. Gere artefatos a partir da fonte. Registre decisões duradouras em [ADR](docs/adr/README.md); para etapas de adoção Orion, mantenha o [plano](docs/implementation-plan.md) e as [ações humanas](docs/human-actions.md) quando houver progresso ou dependência real.
- Mantenha dados reais, credenciais, chaves e conteúdo de `.env` fora de commits, documentação e logs. Confirme banco, armazenamento e destino antes de migrations, seed, recuperação ou publicação. Operações de produção exigem autorização para a ação e o ambiente.
