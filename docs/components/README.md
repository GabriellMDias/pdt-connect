# Componentes de interface

Consulte primeiro o [catálogo gerado](../references/components/README.md), os consumidores e o contrato TypeScript antes de criar um componente. Cada app preserva seu framework, tema e navegação. Componentes que compartilham responsabilidade devem reutilizar a implementação existente; semelhança visual isolada não justifica acoplar regras de domínios diferentes.

| Necessidade | Referência e responsabilidade |
| --- | --- |
| CRUD com cadastro/listagem | [GridForm](grid-form.md), Web |
| Tabelas analíticas, filtros, exportação e virtualização | [Padrão de tabelas](tables.md) e `SimpleTable`, Web |
| Inputs, lookups, diálogos, loaders e permissões | [Catálogo Web](../references/components/web.md), Web |
| Confirmação, detalhes de notificação e diferenças entre diálogos | [Contratos das modais](dialogs.md), Web |
| Seleção local/remota, busca, lotes e virtualização | [MultiSelect](multi-select.md), Web |
| Seleção simples/múltipla de lojas, permissões e URL | [Lojas e seletores](../api/stores.md#seletores-web), API de Configuração / Web |
| Tokens e composição operacional no coletor | [Identidade visual](mobile-visual-identity.md) e [catálogo Mobile](../references/components/mobile.md), PDT Mobile |
| Player, produtos e atualização na TV | [Catálogo Display](../references/components/pdt-display.md), PDT Display |
| Composições de uma feature | [Inventário completo](../references/components/inventory.md) e guia do domínio, responsável pela feature |

## Manutenção

O `components.docs.json` de cada cliente guarda exports públicos esperados, dono, escopo, finalidade, orientação de uso, estados a revisar, acessibilidade e exemplos opcionais. A geração confere exports reais e deriva tipos/assinaturas pela AST. Inclusões, remoções ou renomeações em diretórios compartilhados exigem revisão dos metadados; não criar descrições automáticas para passar no check.

`shared` é reutilizável entre features do mesmo app; `application` compõe serviços, rotas ou contexto da aplicação; `legacy-scaffold` identifica componentes herdados do template Expo, preservados e inventariados para evitar reuso acidental como padrão operacional. As demais telas/composições permanecem sob a feature. O inventário não obriga transformar cada helper privado em API pública.

Preserve vazio, loading, falha, desabilitado, foco e tema quando aplicáveis. Campos visuais com `label` nem sempre fazem associação acessível automaticamente: verifique o nome acessível no consumidor. `PermissionGate` apenas controla visibilidade. `SimpleTable` não concede acesso aos dados nem assume a busca dos blocos remotos. Os guias e o código documentam esses limites sem introduzir mudanças de funcionalidade nesta rodada.

Tipos auxiliares reproduzidos junto ao componente não são necessariamente props públicas. Para interfaces importadas ou contratos do framework, siga o link da fonte. Rode `pnpm docs:generate` e `pnpm docs:check` ao atualizar fontes/metadados.

## Exemplos verificáveis

Dez componentes Web possuem exemplos sintéticos em [`apps/web/test/components/`](../../apps/web/test/components). O Markdown inclui a fonte TSX com imports, estado e callbacks. `tsconfig.examples.json` verifica os tipos sem emitir arquivos. A mesma montagem de teste serve as [demonstrações do portal local](previews.md) com React, MUI e CSS PDT.

Contextos como `MemoryRouter` pertencem ao exemplo isolado. Na aplicação, use o Router já existente; não monte um segundo Router dentro da rota ao adaptar o exemplo de select.

| Componente | Comportamento exercitado |
| --- | --- |
| DefaultButton | Submit por clique/teclado e bloqueio durante envio |
| DefaultInput | Nome acessível fornecido pelo consumidor, valor controlado e disabled |
| DefaultSelect | Contexto Router real, valores numéricos, chaves legadas/atuais da URL e opção desabilitada |
| MultiSelect | Seleção local/única/remota, busca, foco por setas/Tab, restauração ao fechar, foco externo preservado, opções desabilitadas, lotes/limpeza por teclado, vazio, páginas, virtualização, limite e retry; a fixture verifica desativação, ações remotas, foco virtual e seleção única inline/portal |
| WorkspaceDialog | Nome acessível, foco/teclado, Escape, backdrop, busy e sinalização de contexto aninhado |
| ConfirmModal | Cancelamento sem efeitos, texto, teclado, bloqueio durante loading e resposta com falha/retry controlada pelo consumidor |
| NotificationDetailsModal | Ausência de item, texto/datas, fechamento por botão/backdrop, leitura preservada e viewport estreita; limites de foco explícitos no guia |
| ContentLoader | Montagem condicional, status polite, imagem decorativa e área relativa |
| SimpleTable | Vazio, loading, falha pertencente ao consumidor, seleção local, ordenação e ordem das linhas nos arquivos PDF e Excel |
| GridForm | CRUD, busca, ordenação, gates, teclado, foco na abertura/retorno e confirmação; fixtures verificam escrita/recarga/exclusão pendentes, falha/retry, gates, paginação, células e prioridade de foco do consumidor |

Na entrada do componente em `components.docs.json`, use uma referência à fonte em vez de copiar o trecho:

```json
{
  "label": "Ação controlada e envio pendente",
  "source": "apps/web/test/components/button.example.tsx",
  "export": "ButtonExample"
}
```

O formato `source`/`export` está habilitado para Web. O gerador aceita somente `test/components/*.example.tsx` do mesmo app, sem traversal ou symlink, com o export indicado e import direto do componente documentado. Ele lê a AST e o texto; não importa nem executa exemplos. `code` continua aceito para trechos estáticos legados, mas não pode coexistir com `source` e não implica checagem de tipos. Ampliar para clientes nativos exige primeiro seus checks e ambientes de execução.

1. Edite a fonte TSX e mantenha o exemplo sem API, identidade real ou operação externa. Registre-o explicitamente em `apps/web/test/components.fixture.tsx`; metadados não viram código executável automaticamente.
2. Rode `pnpm test:components` na raiz. O comando verifica tipos e 52 cenários de navegador. São 31 nos dez exemplos e 21 nas fixtures de exclusão, estado do MultiSelect, teclado e foco. Cada cenário usa uma página nova e recursos locais. Requisições externas ou à API fazem o teste falhar.
3. Gere e valide a documentação. `validate:web` inclui os tipos e `validate:integration` executa os testes de navegador. A [CI](../ci.md) usa os mesmos comandos.

Os exemplos cobrem os estados descritos acima. Avalie contraste, leitor de tela, fluxos remotos e exportação de dados remotos e virtualização da tabela no contexto consumidor. O exemplo de WorkspaceDialog testa `nestedDialog` com estado sintético. O [GridForm](grid-form.md#exclusão-e-acessibilidade) coordena exclusão/recarga e passa `busy` à confirmação MUI. Os exemplos Mobile e Display e as composições de feature usam suas validações próprias. [Decisão](../adr/0009-exemplos-ui-verificaveis.md)
