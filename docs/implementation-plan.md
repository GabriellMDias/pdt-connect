# Plano de modernização do PDT Connect

O PDT Connect usa os [princípios de engenharia do Orion](adr/0001-adocao-incremental-orion.md) como referência. Escolhas de tecnologia partem de um benefício concreto para o PDT Connect. Cada mudança preserva a funcionalidade, a experiência de uso e a compatibilidade com dados, clientes e implantação existentes. O [ADR 0005](adr/0005-modernizar-com-compatibilidade-e-adotar-pnpm.md) registra a primeira modernização de tecnologia. As [ações humanas](human-actions.md) acompanham as decisões e os acessos que dependem do mantenedor.

| Etapa | Estado | Entrega e critério de conclusão |
| --- | --- | --- |
| 1. Fundação de engenharia | Documentada | Instruções por app, arquitetura, desenvolvimento, ADRs e índice dos guias. |
| 2. Workspace pnpm | Implementado neste PR | Um lockfile para API, Web, Mobile e Display. A instalação, os builds, os testes e a resolução nativa têm evidência e limites registrados no [PR 12](https://github.com/GabriellMDias/pdt-connect/pull/12). A validação da imagem Docker e da release assinada depende do ambiente correspondente. |
| 3. Validação local reproduzível | Planejada | Inventariar checks por app, fixtures e falhas de base. Validar um fluxo existente de ponta a ponta com banco descartável e documentar como reproduzi-lo. |
| 4. Contratos e referências derivadas | Planejada após a etapa 3 | Experimentar geração a partir do Swagger NestJS, do Prisma e do Dicionário de Dados. Inventariar componentes reutilizáveis a partir dos exports e guias atuais. Avaliar tipos de cliente gerados onde reduzirem duplicação real. |
| 5. CI e segurança de dependências | Planejada após a etapa 3 | Propor checks de PR com instalação congelada via pnpm e fixtures descartáveis. Avaliar análise de dependências, detecção de segredos e limites arquiteturais. Confirmar resultados no GitHub antes de tornar checks obrigatórios. [H-01](human-actions.md#h-01) |
| 6. Portal de documentação | Planejada após a etapa 4 | Experimentar navegação e busca sobre os guias existentes e as referências geradas. Validar isolamento do build padrão de produto e decidir o escopo de distribuição interna e exploração de APIs. [H-02](human-actions.md#h-02) |
| 7. Confiabilidade e evolução segura | Planejada após a etapa 3 | Exercitar reenvio da outbox, continuidade do Display, migrations com dados representativos e restauração isolada. Propor sinais de saúde onde houver lacunas observáveis. [H-03](human-actions.md#h-03) [H-04](human-actions.md#h-04) |

## Tecnologias para avaliação futura

| Candidata | Benefício a verificar | Evidência necessária |
| --- | --- | --- |
| Atualização do Node.js e da imagem base | Suporte do runtime e manutenção de segurança | Builds, ferramentas Prisma e Chromium, migrations e startup no ambiente equivalente ao de implantação. |
| Atualização de Expo e React Native | Compatibilidade com Android e correções em módulos nativos | CNG e Gradle nos dois apps, instalação sobre APKs existentes, sincronização do Mobile e navegação por controle remoto no Display. |
| Automação de dependências e validação | Atualizações rastreáveis e feedback reproduzível em PRs | Piloto com lockfile congelado, testes estáveis, permissões mínimas e revisão do ruído gerado. |

## Como manter o plano

- Separe cada modernização de mudanças funcionais. Registre o problema, o benefício, o impacto operacional, a estratégia de recuperação e os checks aplicáveis antes de implementar uma candidata.
- Registre decisões duradouras em [ADRs](adr/README.md). Atualize o estado da etapa com evidência e vincule um bloqueio específico quando ele exigir ação humana.
- Ao consultar outra versão do Orion, registre a revisão avaliada e adapte as práticas aos contratos e ferramentas do PDT Connect.
