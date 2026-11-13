# Plano de modernização do PDT Connect

O PDT Connect usa os [princípios de engenharia do Orion](adr/0001-adocao-incremental-orion.md) como referência. Escolhas de tecnologia partem de um benefício concreto para o PDT Connect. Cada mudança preserva a funcionalidade, a experiência de uso e a compatibilidade com dados, clientes e implantação existentes. O [ADR 0005](adr/0005-modernizar-com-compatibilidade-e-adotar-pnpm.md) registra a primeira modernização de tecnologia. As [ações humanas](human-actions.md) acompanham as decisões e os acessos que dependem do mantenedor.

| Etapa | Estado | Entrega e critério de conclusão |
| --- | --- | --- |
| 1. Fundação de engenharia | Implementada localmente na main | Instruções por app e para documentação, arquitetura, desenvolvimento e ADRs. Guias e contratos Mobile consolidados em `docs`, com índice de assuntos e responsáveis e registros históricos identificados. |
| 2. Workspace pnpm | Implementado localmente na main | Um lockfile para API, Web, Mobile e Display. Instalação, builds, testes e resolução nativa têm evidência e limites no [PR 12](https://github.com/GabriellMDias/pdt-connect/pull/12), ainda uma entrega separada. Release assinada e implantação exigem o ambiente correspondente. |
| 3. Validação local reproduzível | Dicionário, administração Mobile e exemplos Web implementados localmente | [Contratos HTTP e jornada do Dicionário](testing.md) com componentes, cliente, autenticação, serviços e PostgreSQL reais. Administração Mobile inclui escopo, revisão, rollback, repetição e auditoria sanitizada. Seis exemplos Web têm tipos e sete cenários de navegador. Fixtures descartáveis aplicam migrations e separam roles. Falhas de base revisadas: removidos 12 scaffolds sem cenários; 880 testes unitários aprovados e 21 skips herdados. Expandir a cobertura por risco e domínio. |
| 4. Contratos e referências derivadas | Catálogos e dois domínios OpenAPI implementados localmente | [Documentação viva](living-documentation.md): 125 tabelas, 1.362 colunas, 45 enums, 78 fontes UI e inventário de 362 rotas/211 DTOs. Dicionário (14 operações) e administração Mobile (7) com respostas HTTP reais verificadas por schema. `docs:check` verifica completude, exports, drift e links. Preservada a curadoria administrativa. |
| 5. CI e segurança de dependências | Primeira implementação local; execução remota pendente | [Validação canônica e workflows](ci.md) para os quatro apps, contratos/PostgreSQL/browser e builds Node 20. Actions fixadas por SHA, token somente leitura e revisão de dependências opt-in. Gate bloqueia capacidades ausentes, ignoradas ou com falha. Confirmar execução no GitHub e elegibilidade dos recursos antes de tornar checks obrigatórios. [H-01](human-actions.md#h-01) |
| 6. Portal de documentação | Planejada após a etapa 4 | Experimentar navegação e busca sobre os guias existentes e as referências geradas. Validar isolamento do build padrão de produto e decidir o escopo de distribuição interna e exploração de APIs. [H-02](human-actions.md#h-02) |
| 7. Confiabilidade e evolução segura | Planejada após a etapa 3 | Exercitar reenvio da outbox, continuidade do Display, migrations com dados representativos e restauração isolada. Propor sinais de saúde onde houver lacunas observáveis. [H-03](human-actions.md#h-03) [H-04](human-actions.md#h-04) |

## Tecnologias para avaliação futura

| Candidata | Benefício a verificar | Evidência necessária |
| --- | --- | --- |
| Atualização do Node.js e da imagem base | Suporte do runtime e manutenção de segurança | Builds, ferramentas Prisma e Chromium, migrations e startup no ambiente equivalente ao de implantação. |
| Atualização de Expo e React Native | Compatibilidade com Android e correções em módulos nativos | CNG e Gradle nos dois apps, instalação sobre APKs existentes, sincronização do Mobile e navegação por controle remoto no Display. |
| Automação de dependências e validação | Atualizações rastreáveis e feedback reproduzível em PRs | Piloto com lockfile congelado, testes estáveis, permissões mínimas e revisão do ruído gerado. |

## Próximos incrementos de documentação

- **Contratos HTTP:** Dicionário e administração Mobile possuem exportação isolada e testes HTTP reais; seguir para outros domínios conforme risco (79 das 362 rotas possuem `ApiOperation` nesta revisão). [Evidência Mobile](validation/2026-11-13-mobile-device-contracts.md). Avaliar tipos de cliente gerados quando reduzirem duplicação comprovada. Os dois OpenAPI parciais não substituem os contratos restantes.
- **Compatibilidade administrativa Mobile:** avaliar em mudança própria o descarte de campos extras pelo pipe global, a normalização permissiva de `storeIds` e a política de retry/erro em conflitos de serialização. O contrato desta rodada registra o comportamento atual e testa revisão obsoleta; não o endurece silenciosamente nem comprova todos os entrelaçamentos concorrentes.
- **UI:** seis exemplos Web de componentes existentes agora são fontes TSX tipadas e verificadas no navegador, consumidas pelo Markdown sem execução. [Formato e limites](components/README.md#exemplos-verificáveis) · [Evidência](validation/2026-11-13-component-examples.md). Ampliar por risco para outras composições e clientes; não promover o scaffold Expo a padrão visual. Portal interativo e auditoria de acessibilidade completa continuam em etapas próprias.
- **Dados:** manter cobertura na mesma mudança de cada tabela/coluna. Complementar especificações de unidades herdadas do ERP e retenção por domínio quando houver contrato definido; não inventar políticas nem consultar dados reais para preencher documentação. Validar mudanças físicas no PostgreSQL 16 e em upgrade de bancos SQLite representativos.
- **Contrato físico/lógico existente:** avaliar separadamente `DashboardLauncher.keywords`: Prisma declara `String[]` com default vazio e a migration permite SQL NULL. A referência registra a estrutura física atual; esta rodada não altera dados nem DDL para alinhar os contratos.
- **CI e portal:** executar e observar os workflows no GitHub antes de ativar proteção; revisão de dependências e automação de atualizações dependem da H-01. Portal permanece em etapa própria, com isolamento do produto e acesso decidido em H-02. [Evidência local da CI](validation/2026-11-13-ci.md)
- **Cobertura de testes:** criar cenários reais de cadastros, rateio/comparativo e Sankhya conforme risco; os scaffolds removidos não ofereciam essa cobertura. Revisar os 21 skips herdados e ampliar jornadas, acessibilidade e upgrades sem marcar pré-requisitos ausentes como sucesso. [Evidência atual](validation/2026-11-12-http-contracts.md)

## Como manter o plano

- Separe cada modernização de mudanças funcionais. Registre o problema, o benefício, o impacto operacional, a estratégia de recuperação e os checks aplicáveis antes de implementar uma candidata.
- Registre decisões duradouras em [ADRs](adr/README.md). Atualize o estado da etapa com evidência e vincule um bloqueio específico quando ele exigir ação humana.
- Ao consultar outra versão do Orion, registre a revisão avaliada e adapte as práticas aos contratos e ferramentas do PDT Connect.
