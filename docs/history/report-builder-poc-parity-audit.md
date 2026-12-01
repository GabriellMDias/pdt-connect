> Registro histórico preservado. As conclusões descrevem a revisão original; confira o comportamento vigente no código e nos [guias atuais](../catalog.md). Não execute procedimentos antigos sem essa revisão.

# Auditoria de paridade do Report Builder com a POC

## Objetivo e escopo

Esta auditoria compara funcionalmente a POC em `poc-report-builder-reference` com o Report Builder integrado ao PDT Connect. A POC foi tratada exclusivamente como referência: nenhum arquivo dela foi alterado, importado ou transformado em dependência de runtime.

A classificação descreve o estado após as correções pequenas e diretamente relacionadas feitas durante esta auditoria:

- **OK**: disponível e funcional no escopo suportado pela POC;
- **PARCIAL**: existe, mas falta parte do comportamento ou da edição visual da POC;
- **AUSENTE**: não foi integrado;
- **DIFERENTE INTENCIONALMENTE**: diverge por uma decisão arquitetural do PDT Connect;
- **BUG**: comportamento incorreto confirmado. Os bugs encontrados e corrigidos estão marcados como **BUG → OK**.

Principais pontos de evidência:

- POC: `apps/web/src/pages/DesignerPage.tsx`, `apps/web/src/pages/ReportFormPage.tsx`, `apps/api/src/report-executions`, `apps/api/src/report-designer` e `apps/api/src/pdf-export` dentro de `poc-report-builder-reference`;
- PDT Connect web: `apps/web/src/features/report-builder`;
- PDT Connect API: `apps/api/src/report-builder`;
- persistência: models `Report`, `ReportVersion`, `ReportLauncher` e `ReportExecution` em `apps/api/prisma/schema.prisma`.

## Resumo executivo

O PDT Connect possui a espinha dorsal do Designer e da execução final: catálogo, DRAFT/PUBLISHED, Monaco/Report Query, parâmetros, Fields, Variables, Bands, Groups, Inspector, canvas, Preview e PDF pela mesma engine. A integração não é uma cópia da POC: foi dividida em componentes menores, usa os componentes e permissões do PDT Connect e restringe datasource a `VRMASTER` e `PDT_CONNECT`.

Os recursos essenciais estão presentes, mas a paridade visual avançada ainda não é total. Os maiores gaps são propriedades avançadas de componentes, réguas do canvas, guias inteligentes e submenus contextuais. Preview/PDF compartilham a mesma engine e têm testes unitários, porém esta auditoria não executou uma comparação visual pixel a pixel com banco real.

Foram encontrados quatro defeitos funcionais diretamente relacionados e corrigidos:

1. Group Header/Footer editados no layout podiam ser executados a partir de uma cópia antiga embutida no Group;
2. renomear ou excluir um Group podia deixar Variables com `resetGroupName` inválido;
3. Parameters `select`/`multiSelect` manuais podiam tentar buscar opções no Data Dictionary;
4. `mode` era persistido, mas não editável, e o canvas não respeitava transparência como o renderer.

Também foi removida da interface a opção `showRulers`, que não tinha efeito. Réguas permanecem registradas como pendência, sem deixar um controle enganoso habilitado.

## Matriz de paridade

### Report

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Criação | **OK** | `ReportCatalogPage.tsx` cria key, nome, descrição, datasource e controle de acesso; `ReportBuilderService.create` cria o Report e o primeiro DRAFT. |
| Edição | **OK** | Revisão de 22/09: `ReportCatalogPage.tsx` oferece modal para nome, descrição, ativo e acesso; chave/fonte permanecem imutáveis. Cancelamento e salvamento têm regressão em navegador. |
| Descrição | **OK** | Cadastrada, exibida e editável no catálogo, sem alterar a identidade do relatório. |
| Datasource | **DIFERENTE INTENCIONALMENTE** | A POC cadastra conexões arbitrárias; o PDT Connect aceita somente `VRMASTER` e `PDT_CONNECT`, por `ReportDataSourceService`/`ReportSqlService`. O datasource é definido na criação e não é trocado depois, evitando mudança silenciosa de semântica. |
| Versionamento | **OK** | `ReportBuilderService` mantém snapshots imutáveis publicados, revisão otimista do DRAFT e cria novo DRAFT a partir do PUBLISHED. |
| Draft/Published | **OK** | Preview do Designer solicita DRAFT; Launcher e runtime solicitam PUBLISHED. A engine rejeita combinação de contexto inválida em `ReportExecutionEngineService.assertExecutionContext`. |

### SQL

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Monaco | **OK** | `ReportQueryModal.tsx` usa `@monaco-editor/react` com linguagem SQL. |
| Report Query | **OK** | Modal acessível pela topbar, com SQL, Parameters, Fields e Variables. |
| Parameters | **OK** | Lista lateral aceita drag/double-click e insere `:nome`; backend compila binds em `ReportSqlService`. |
| Validação | **OK** | `validateSql` usa o serviço SQL central: somente SELECT/WITH, uma statement, palavras/funções bloqueadas e timeout. |
| Detect fields | **OK** | `detectFields` executa a consulta limitada e substitui metadados somente após ação explícita. |
| Sample | **OK** | `sampleSql` executa com valores de amostra e limite próprio; resultado é mostrado em tabela. |
| Mensagens de erro | **OK** | Modal mantém feedback contextual da API; `ReportSqlService` sanitiza falhas antes de devolvê-las. Requisições canceladas não exibem erros antigos. |

### Parameters

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Manual | **BUG → OK** | `MetadataDialog.tsx` agora permite manter opções locais e `ReportPreviewPanel.tsx` só consulta o backend para fonte `DATA_DICTIONARY`. |
| Tipos | **OK** | text/string, integer, decimal, boolean, date, datetime, time, uuid, select e multiSelect existem no tipo web e em `ReportParametersService`. |
| Defaults | **OK** | Editáveis no Inspector com validação tipada de booleanos, números, períodos e arrays; selects normalizam os valores pelo tipo das opções. A API continua sendo a validação definitiva. |
| Sample | **OK** | Editável e usado por validação/detecção/amostra no Report Query. |
| Select | **BUG → OK** | Opções estáticas podem ser cadastradas como array JSON validado; opções de Data Dictionary continuam carregadas pelo endpoint seguro. |
| multiSelect | **BUG → OK** | Mesmo conserto de Select; a engine valida array e gera bind sem concatenar valores. |
| Data Dictionary | **OK** | Entidade, valueField e displayField são selecionados no modal; options passam pelo serviço de parâmetros e pela checagem de acesso. |
| Inspector | **OK** | Adicionar, editar, duplicar, excluir e copiar `$P{}` em `ReportDesignerPage.tsx`/`PaletteInspector.tsx`. |
| Expressions | **OK** | `$P{}` é resolvido por `ReportExpressionService`; SQL usa `:nome` compilado para binds. Não há `eval`/`new Function`. |

### Fields

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Detecção | **OK** | Detect Fields usa metadados do driver e retorna nome/OID/tipo lógico. |
| Tipos | **PARCIAL** | O mapeamento cobre os tipos lógicos principais, mas não preserva toda a riqueza de tipo PostgreSQL (por exemplo domínio, precisão/escala e nulabilidade da expressão). Código: `ReportBuilderController.detectFields` e `ReportSqlService`. |
| Metadata | **OK** | Nome é imutável no editor; label, tipo, visible e format podem ser ajustados em `MetadataDialog.tsx`. |
| Format | **OK** | Persistido no Field e usado como fallback por `ReportExpressionService.format`. |
| Inspector | **OK** | Visualização, edição, copiar `$F{}` e atalho para atualizar via Report Query. |

### Variables

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| count | **OK** | Implementado e testado em `ReportCalculationService`. |
| sum | **OK** | Implementado e testado em `ReportCalculationService`. |
| avg | **OK** | Implementado e testado em `ReportCalculationService`. |
| min | **OK** | Implementado e testado em `ReportCalculationService`. |
| max | **OK** | Implementado e testado em `ReportCalculationService`. |
| Report reset | **OK** | Calculado no escopo do relatório. |
| Group reset | **BUG → OK** | Cálculo já existia; a auditoria corrigiu rename/delete de Group para atualizar ou converter referências de `resetGroupName`. |
| Inspector | **OK** | Adicionar, editar, duplicar, excluir e copiar `$V{}`. |

### Page

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| A3 | **OK** | Preset em `designer-utils.ts`; renderer/PDF usam dimensões persistidas. |
| A4 | **OK** | Idem. |
| A5 | **OK** | Idem. |
| Letter | **OK** | Preset `LETTER`. |
| Legal | **OK** | Preset `LEGAL`. |
| Custom | **OK** | Largura/altura editáveis quando `CUSTOM`. |
| Portrait | **OK** | Recalcula preset e persiste orientação. |
| Landscape | **OK** | Recalcula preset e persiste orientação. |
| Margins | **OK** | Quatro margens editáveis e consideradas por canvas, paginação e PDF. |

Observação adicional: a POC renderiza réguas horizontal/vertical. O PDT Connect ainda não as possui (**AUSENTE**). Durante a auditoria foi removido o checkbox sem efeito; o campo legado permanece compatível no JSON.

### Bands

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Todas as Bands | **OK** | Title, Page Header, Column Header, Detail, Column Footer, Page Footer, Summary e Header/Footer de Group existem no modelo, Designer e renderer. |
| Add/remove | **OK** | Bands opcionais podem ser removidas/restauradas; Detail é protegida. Group bands nascem com o Group. |
| Hide/show | **OK** | `enabled` é editável e respeitado no canvas/renderer. |
| Resize | **OK** | Handle vertical em `DesignerCanvas.tsx`; permite altura menor que o conteúdo. |
| Snap | **OK** | Resize aproxima do maior limite inferior dos componentes (6 px) e mostra guia. |
| Overflow warning | **OK** | Canvas e Inspector exibem aviso; Preview/PDF não renderizam o aviso. |
| Adjust to content | **OK** | Menu da Band calcula o maior `y + height`. |

### Groups

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Múltiplos | **OK** | Array ordenado de Groups no DRAFT; cálculo detecta quebras aninhadas. |
| Reorder | **OK** | Inspector Move Up/Down altera a ordem persistida e a engine a respeita. |
| Header/Footer | **BUG → OK** | O Designer edita as Bands canônicas em `layout.bands`. `snapshotOf` agora reconcilia as cópias do Group pelo id antes de calcular/renderizar. Há teste de regressão em `report-execution-engine.service.spec.ts`. |
| Variables por Group | **BUG → OK** | Reset funciona na engine; rename/delete deixam de produzir referência órfã. |

### Inspector

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Árvore | **OK** | Report → Page/Parameters/Fields/Variables/Bands/Groups; Group contém Header/Footer e componentes. |
| Collapse | **OK** | Cada seção e nó composto alterna expansão. |
| Default collapsed | **OK** | `expanded` inicia como `new Set()` em `PaletteInspector.tsx`. |
| Icons | **OK** | Ícones MUI por categoria e item. |
| Ellipsis | **OK** | `truncate` e `title` preservam tooltip com texto completo. |
| Selection | **OK** | Canvas e Inspector compartilham Selection; seleção de componente expande seu caminho. |
| Menus | **PARCIAL** | As ações específicas existem, mas são apresentadas em lista plana; a POC organiza blocos em submenus. Código: `ContextMenu.tsx` e `ReportDesignerPage.tsx`. |
| Component groups | **OK** | Nó próprio, seleção sincronizada e ações de ungroup/lock/hide. |

### Palette

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Componentes corretos | **DIFERENTE INTENCIONALMENTE** | Contém Static, Field, Parameter, Variable, Image, Line, Rectangle, Table, Rich Text, Page Number, Date/Time e placeholders de Barcode/Chart. `List` e `Subreport` da POC não foram expostos porque não integravam o escopo funcional solicitado. |
| Sem Bands/Groups | **OK** | Palette deriva somente de `componentLabels`; Bands e Groups são administrados no Inspector. |

### Canvas

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Drag | **OK** | Palette → Band e movimentação com `react-rnd`. |
| Resize | **OK** | Componentes e Bands redimensionáveis; lock bloqueia interação do componente. |
| Snap | **PARCIAL** | Snap to grid está correto; não há snap inteligente completo entre arestas/centros de componentes como na POC. |
| Guides | **PARCIAL** | Exibe guias de posição durante drag/resize de Band, mas não calcula todas as guias de alinhamento entre componentes da POC. |
| Grid | **OK** | Configurável e pode ser exibido/desativado. |
| Zoom | **OK** | Controles de zoom na topbar, aplicados ao canvas e ao `react-rnd`. |
| Keyboard | **OK** | Delete, Ctrl+D/C/V/Z/Y/S, setas, Shift+setas e Esc em `ReportDesignerPage.tsx`. |
| Multi-select | **OK** | Ctrl/Cmd seleciona vários componentes; operações rejeitam implicitamente Bands distintas. |
| Copy/paste | **OK** | Clipboard interno com deslocamento e preservação do modelo. |
| Undo/redo | **OK** | Históricos `past`/`future`, topbar e atalhos. |
| Pan | **OK** | Alt+drag ou botão do meio move o viewport. |

### Context Menu

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Component | **OK** | Edit, duplicate, delete, copy/style, lock/hide, layers, align/size/position e group/ungroup. |
| Multiple | **OK** | Align, distribute, same size, group, delete, lock e hide atuam sobre a seleção da mesma Band. |
| Band | **OK** | Properties, Add Component, Paste, Adjust Height, Hide/Show e Remove/Restore. |
| Inspector | **OK** | Ações específicas para Parameters, Fields, Variables, Bands, Groups, Components e Component Groups. |
| Viewport positioning | **OK** | `ContextMenu.tsx` mede o menu e corrige X/Y, com altura máxima e scroll interno. |
| Submenus | **AUSENTE** | O menu integrado é plano; não existe equivalente ao `ContextMenuSubmenu` da POC nem reposicionamento independente de submenu. |

### Properties

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Textos | **PARCIAL** | Família (select), tamanho, ênfases, alinhamento, line height, letter spacing, cores e padding funcionam. Faltam editor de placeholder/help, stretch/position/evaluation e controles por lado da POC. |
| Border | **PARCIAL** | Width/style/color uniforme funciona; bordas por lado e radius não estão expostos. |
| Image | **PARCIAL** | Source seguro, alt e object-fit funcionam. Não há controles avançados de alinhamento/escala da POC. |
| Line | **PARCIAL** | Cor/width/style funcionam, mas somente linha horizontal; orientação diagonal/vertical não foi integrada. |
| Rectangle | **PARCIAL** | Geometria, background e border genéricos funcionam; propriedades específicas avançadas não existem. |
| Table | **PARCIAL** | Seleção de Fields e renderer tabular funcionam; larguras, headers/footers e estilos por coluna da POC não estão completos. Paginação interna/repetição de cabeçalho também é uma limitação conhecida da própria POC. |
| Page | **OK** | Size/orientation/custom/margins/grid/snap/guides ficam no painel direito. |
| Band | **PARCIAL** | Height, background, visible e Print When funcionam; `splitType` oferece somente Stretch e não possui editor porque não há alternativas realmente suportadas. |
| Print When | **OK** | Band e componente usam parser central seguro para `$F{}`, `$P{}`, `$V{}`, comparações, booleanos e parênteses. |
| Visible | **OK** | Componente/Band respeitados por canvas e renderer. |
| Locked | **OK** | Bloqueia drag/resize no Designer; é propriedade de design, sem efeito necessário na saída. |
| zIndex | **OK** | Editável, ações de layer e ordenação no HTML. |
| Mode | **BUG → OK** | O painel agora expõe Transparent/Opaque e o canvas usa a mesma regra do renderer. |
| Format | **BUG → OK** | O painel agora expõe format/pattern em componentes textuais; Field format continua como fallback. |
| Overflow | **OK** | hidden/visible/auto persistido e aplicado. |

Os placeholders Barcode e Chart continuam claramente identificados e sem opções falsas de renderização. Rich Text é sanitizado no Designer e novamente na API.

### Component Groups

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Create | **OK** | Somente componentes da mesma Band; cria metadata em `layout.componentGroups`. |
| Select | **OK** | Inspector seleciona o grupo e sincroniza os componentes membros. |
| Move | **OK** | Drag de um membro selecionado move o conjunto; lock/hide também podem ser aplicados ao grupo. |
| Ungroup | **OK** | Remove somente a metadata do agrupamento. |
| Persist | **OK** | Faz parte do JSON de layout do DRAFT/PUBLISHED. |

Limitação menor: não há editor de nome nem validação explícita para impedir um componente em múltiplos grupos; por isso o modelo deve ser endurecido numa evolução posterior, sem bloquear o fluxo atual.

### Preview

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Correctness | **PARCIAL** | `ReportPreviewPanel.tsx` usa o HTML da engine central em `iframe sandbox` sem scripts. Bands, Groups, Variables, expressions e paginação têm testes de serviço. Não foi executada nesta auditoria uma comparação visual automatizada/pixel a pixel com a POC e um PostgreSQL real. |

### PDF

| Recurso | Estado | Evidência e observação |
| --- | --- | --- |
| Correctness | **PARCIAL** | `ReportPdfService` imprime exatamente o HTML da mesma engine com Puppeteer, bloqueia protocolos não permitidos, desativa JavaScript, aplica timeout e fecha page/browser em erro. A equivalência estrutural é coberta por testes, mas faltou prova visual end-to-end nesta auditoria. |

## Divergências encontradas

1. Catálogo sem edição posterior de nome/descrição, embora a API suporte.
2. Metadados de Fields menos ricos que a introspecção PostgreSQL completa.
3. Réguas ausentes.
4. Snap/guias de alinhamento menos completos.
5. Menus contextuais planos e sem submenus.
6. Propriedades avançadas de texto, borda, imagem, linha, retângulo e tabela incompletas.
7. Ausência de comparação visual automatizada Preview/PDF.
8. Component Groups sem rename e sem restrição formal de associação única.

## Corrigido durante a auditoria

1. `ReportExecutionEngineService.snapshotOf` passou a considerar `layout.bands` como fonte canônica dos Header/Footer de Group.
2. Foi adicionado teste de regressão garantindo que a Band editada no layout chega ao cálculo.
3. Rename de Group atualiza `resetGroupName`; delete converte Variables afetadas para reset de Report.
4. Select/multiSelect local ganhou editor JSON validado e deixou de acionar endpoint de Data Dictionary.
5. O mesmo critério de options foi aplicado ao formulário de agendamento de relatório.
6. `mode`, `format`, `lineHeight`, `letterSpacing` e alinhamento justified foram expostos onde a engine já oferecia suporte.
7. O canvas passou a respeitar Transparent/Opaque.
8. O toggle de réguas sem efeito foi retirado da UI.

## Pendências recomendadas

Ordem sugerida, sem misturar com novas funcionalidades de domínio:

1. criar testes comportamentais do Designer (seleção, menus, drag/resize, Inspector e teclado);
2. adicionar suíte visual de golden images para Preview/PDF;
3. implementar réguas e guias/snap de alinhamento usando a mesma matemática da POC, adaptada ao canvas atual;
4. evoluir `ContextMenu` para submenus com colisão de viewport;
5. portar somente propriedades avançadas que a engine consiga realmente renderizar, adicionando teste por propriedade;
6. completar edição de nome/descrição no catálogo;
7. enriquecer metadata de Field sem prometer nulabilidade/precisão que uma expressão SQL não consiga determinar de forma confiável;
8. validar associação única e permitir rename de Component Groups.

## Diferenças intencionais

- **Datasources:** não há cadastro arbitrário de conexões; somente `VRMASTER` e `PDT_CONNECT` passam pela camada central de fontes e SQL segura.
- **UI:** a identidade visual, botões, inputs, modais, toast e navegação são do PDT Connect, não da POC.
- **Arquitetura:** a POC concentra grande parte do Designer em uma página; a integração separa canvas, Inspector, propriedades, query e preview.
- **Parameters de lookup:** o Data Dictionary é a fonte curada para opções dinâmicas. Não foi portado um editor de SQL arbitrário por parâmetro.
- **Palette:** List/Subreport não foram expostos porque não faziam parte do conjunto funcional integrado; Barcode/Chart continuam placeholders explícitos.
- **Split/stretch/evaluation:** opções sem suporte real não aparecem habilitadas. O renderer assume somente o subconjunto declarado, em vez de persistir configurações silenciosamente ignoradas.

## Conclusão

A implementação integrada cobre o fluxo essencial validado pela POC e preserva as decisões arquiteturais do PDT Connect. Após as correções desta auditoria, não restou bug conhecido que invalide Groups, Variables por Group, options locais ou mode no fluxo suportado. A paridade que falta está concentrada em ergonomia avançada do Designer e comprovação visual automatizada, não na existência da engine central ou no versionamento DRAFT/PUBLISHED.

## Validação executada

- frontend: ESLint focado nos arquivos alterados — aprovado;
- frontend: `npm run test:report-builder` — 8 testes aprovados;
- frontend: `npm run build` — aprovado, mantendo apenas o aviso preexistente de chunk grande do Vite;
- API: suíte focada `src/report-builder` — 9 suites e 35 testes aprovados;
- API: `npm run build` — aprovado;
- API: Prettier aplicado e verificado nos arquivos alterados.

A suíte Jest focada precisou de `--forceExit` porque o processo mantém handles abertos depois dos testes. Isso não causou falhas: todas as assertions concluíram antes da saída forçada, mas o handle pendente deve ser investigado separadamente da paridade funcional.
