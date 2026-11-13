# Componentes de interface

Consulte primeiro o [catálogo gerado](../references/components/README.md), os consumidores e o contrato TypeScript antes de criar um componente. Cada app preserva seu framework, tema e navegação. Componentes que compartilham responsabilidade devem reutilizar a implementação existente; semelhança visual isolada não justifica acoplar regras de domínios diferentes.

| Necessidade | Referência e responsabilidade |
| --- | --- |
| CRUD com cadastro/listagem | [GridForm](grid-form.md), Web |
| Tabelas analíticas, filtros, exportação e virtualização | [Padrão de tabelas](tables.md) e `SimpleTable`, Web |
| Inputs, lookups, diálogos, loaders e permissões | [Catálogo Web](../references/components/web.md), Web |
| Tokens e composição operacional no coletor | [Identidade visual](mobile-visual-identity.md) e [catálogo Mobile](../references/components/mobile.md), PDT Mobile |
| Player, produtos e atualização na TV | [Catálogo Display](../references/components/pdt-display.md), PDT Display |
| Composições de uma feature | [Inventário completo](../references/components/inventory.md) e guia do domínio, responsável pela feature |

## Manutenção

O `components.docs.json` de cada cliente guarda exports públicos esperados, dono, escopo, finalidade, orientação de uso, estados a revisar, acessibilidade e exemplos opcionais. A geração confere exports reais e deriva tipos/assinaturas pela AST. Inclusões, remoções ou renomeações em diretórios compartilhados exigem revisão dos metadados; não criar descrições automáticas para passar no check.

`shared` é reutilizável entre features do mesmo app; `application` compõe serviços, rotas ou contexto da aplicação; `legacy-scaffold` identifica componentes herdados do template Expo, preservados e inventariados para evitar reuso acidental como padrão operacional. As demais telas/composições permanecem sob a feature. O inventário não obriga transformar cada helper privado em API pública.

Preserve vazio, loading, falha, desabilitado, foco e tema quando aplicáveis. Campos visuais com `label` nem sempre fazem associação acessível automaticamente: verifique o nome acessível no consumidor. `PermissionGate` apenas controla visibilidade. `SimpleTable` não concede acesso aos dados nem assume a busca dos blocos remotos. Os guias e o código documentam esses limites sem introduzir mudanças de funcionalidade nesta rodada.

Exemplos do catálogo são trechos estáticos com dados sintéticos e callbacks fornecidos pelo consumidor. Tipos auxiliares reproduzidos junto ao componente não são necessariamente props públicas. Para interfaces importadas ou contratos do framework, siga o link da fonte. Rode `pnpm docs:generate` e `pnpm docs:check` ao atualizar fontes/metadados.
