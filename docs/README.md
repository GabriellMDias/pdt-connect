# Documentação do PDT Connect

| Preciso de | Onde começar |
| --- | --- |
| Entender a estrutura, os limites entre os apps e as fontes de dados | [Arquitetura e princípios](architecture.md) |
| Configurar o ambiente e desenvolver | [Desenvolvimento](development.md) |
| Executar contratos, jornadas e concorrência com banco descartável | [Validação reproduzível](testing.md) |
| Reproduzir os checks dos quatro apps e da CI | [Validação local e CI](ci.md) |
| Encontrar o motivo de uma decisão arquitetural | [Índice de ADRs](adr/README.md) |
| Encontrar guias funcionais, integrações e operação | [Guias por assunto e área responsável](catalog.md) |
| Alterar um app | [API](../apps/api/AGENTS.md), [Web](../apps/web/AGENTS.md), [PDT Mobile](../apps/mobile/AGENTS.md), [PDT Display](../apps/pdt-display/AGENTS.md) |
| Acompanhar a adoção Orion | [Plano de implementação](implementation-plan.md) |
| Ver decisões, acessos ou validações que dependem do mantenedor | [Ações humanas](human-actions.md) |
| Abrir as referências no navegador | [Portal local](living-documentation.md#portal-local) |
| Gerar e validar a documentação viva | [Fontes e comandos](living-documentation.md) |
| Consultar todas as tabelas, colunas e enums do PDT | [Bancos e dicionário](database/README.md), [catálogo de tabelas](database/tables.md) |
| Reutilizar componentes de interface | [Componentes](components/README.md) |
| Consultar rotas e contratos da API | [API](api/README.md) |

## Manutenção

Quem altera um contrato ou procedimento atualiza a documentação da área na mesma mudança. As áreas da tabela de guias indicam onde revisar mudanças e identificar quem conhece o assunto. O mantenedor do repositório coordena revisões que cruzam áreas.

- Os READMEs apresentam o projeto e orientam a execução. Os `AGENTS.md` reúnem instruções curtas para trabalhar nos respectivos escopos.
- Todo conteúdo técnico e operacional fica em `docs/`, incluindo os contratos Mobile. READMEs e AGENTS junto ao código encaminham às fontes canônicas.
- `references/` contém saídas geradas; `history/` preserva diagnósticos, auditorias e propostas da revisão original. O catálogo distingue esses registros dos procedimentos vigentes.
- Código, contratos e migrations descrevem o comportamento executável. Documente no guia o significado, as restrições e os procedimentos. Atualize as fontes e regenere as saídas que o projeto já deriva, como o manifesto Prisma do [Dicionário de Dados](database/data-dictionary.md).
