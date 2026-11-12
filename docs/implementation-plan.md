# Plano de adoção das práticas Orion

PDT Connect adota práticas de engenharia incrementalmente sobre os quatro apps em produção. O [ADR 0001](adr/0001-adocao-incremental-orion.md) registra o escopo e a revisão de referência. A [arquitetura](architecture.md) descreve o sistema vigente. Este plano acompanha o trabalho de adoção, e as [ações humanas](human-actions.md) registram as decisões e acessos de responsabilidade do mantenedor.

| Etapa | Estado | Entrega e critério de conclusão |
| --- | --- | --- |
| 1. Fundação de engenharia | Entregue neste PR | Instruções globais e por app, arquitetura, desenvolvimento, ADRs, índice dos guias e este plano. Conferir caminhos, comandos e fronteiras contra o repositório, e registrar os resultados de validação no PR. |
| 2. Validação local reproduzível | Planejada | Inventariar checks por app, pré-requisitos de fixtures e falhas de base. Tornar reproduzíveis os checks essenciais com os lockfiles npm e bancos descartáveis. Validar um fluxo existente de ponta a ponta e documentar como repetir os resultados. |
| 3. Contratos e referências derivadas | Planejada após a etapa 2 | Experimentar num domínio existente a geração a partir do Swagger NestJS, do Prisma e do Dicionário de Dados. Inventariar componentes reutilizáveis a partir dos exports e guias atuais. Verificar reprodutibilidade e detectar divergência entre fontes e saídas. Avaliar tipos de cliente gerados somente onde reduzirem duplicação real. |
| 4. CI e segurança de dependências | Planejada após a etapa 2 | Propor checks de PR que executem a validação local com npm e fixtures descartáveis. Avaliar análise de dependências, detecção de segredos e limites arquiteturais conforme o risco e a estabilidade dos checks. Confirmar resultados no GitHub antes de tornar checks obrigatórios. [H-01](human-actions.md#h-01) |
| 5. Portal de documentação | Planejada após a etapa 3 | Experimentar navegação e busca sobre os guias existentes e as referências geradas. Validar acesso local e ausência do conteúdo de engenharia no build padrão de produto. Submeter distribuição interna e exploração interativa de APIs a decisão de escopo. [H-02](human-actions.md#h-02) |
| 6. Confiabilidade e evolução segura | Planejada após a etapa 2 | Priorizar os fluxos de risco existentes. Validar falha e reenvio da outbox, continuidade do Display, migrations com dados representativos e restauração isolada. Propor diagnósticos estruturados e sinais de saúde onde houver lacunas observáveis. [H-03](human-actions.md#h-03) [H-04](human-actions.md#h-04) |

## Como manter o plano

- Abra cada etapa em mudança própria. Registre a evidência, o próximo resultado verificável e o bloqueio específico quando houver. O estado das demais etapas continua planejado até haver execução aprovada.
- Para o piloto, prefira um fluxo em uso com contrato, permissões, dados e testes reais do repositório. Reutilize o Dicionário de Dados, os componentes Web e as rotinas de sincronização como fontes para a análise de cada área.
- Trate propostas de SDK, telemetria externa, automação de dependências e distribuição do portal como decisões com impacto concreto. Revise custo, compatibilidade e destino antes de escolher implementação. A estratégia de derivação de projetos novos e o versionamento do framework pertencem ao Orion.
- Ao rever outra versão do Orion, compare as práticas com as necessidades do PDT Connect, registre a revisão avaliada e atualize as etapas afetadas. Use [ADRs](adr/README.md) para decisões duradouras e o [índice](README.md) para orientar quem executa o trabalho.

Referência de escopo e sequência. [Plano Orion na revisão avaliada](https://github.com/GabriellMDias/Orion/blob/6fe8aa850d9fc3d8e78584c6f4af27d524e3ac75/docs/implementation-plan.md)
