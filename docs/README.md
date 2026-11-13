# Documentação do PDT Connect

| Preciso de | Onde começar |
| --- | --- |
| Entender a estrutura, os limites entre os apps e as fontes de dados | [Arquitetura e princípios](architecture.md) |
| Configurar o ambiente, desenvolver e validar uma mudança | [Desenvolvimento](development.md) |
| Encontrar o motivo de uma decisão arquitetural | [Índice de ADRs](adr/README.md) |
| Trabalhar no Dicionário de Dados, componentes, integrações ou operação | [Guias por assunto e área responsável](../guides/README.md) |
| Alterar um app | [API](../apps/api/AGENTS.md), [Web](../apps/web/AGENTS.md), [PDT Mobile](../apps/mobile/AGENTS.md), [PDT Display](../apps/pdt-display/AGENTS.md) |
| Acompanhar a adoção Orion | [Plano de implementação](implementation-plan.md) |
| Ver decisões, acessos ou validações que dependem do mantenedor | [Ações humanas](human-actions.md) |

## Manutenção

Quem altera um contrato ou procedimento atualiza a documentação da área na mesma mudança. As áreas da tabela de guias indicam onde revisar mudanças e identificar quem conhece o assunto. O mantenedor do repositório coordena revisões que cruzam áreas.

- Os READMEs apresentam o projeto e orientam a execução. Os `AGENTS.md` reúnem instruções curtas para trabalhar nos respectivos escopos.
- Este diretório mantém as práticas de engenharia, as decisões e o plano de adoção.
- `guides/` mantém os guias técnicos e operacionais nos caminhos existentes. `apps/mobile/docs/` mantém os contratos locais de autenticação e transmissão. O índice dos guias indica os registros históricos que exigem confirmação no código antes de reutilização.
- Código, contratos e migrations descrevem o comportamento executável. Documente no guia o significado, as restrições e os procedimentos. Atualize as fontes e regenere as saídas que o projeto já deriva, como o manifesto Prisma do [Dicionário de Dados](../guides/data-dictionary.md).
