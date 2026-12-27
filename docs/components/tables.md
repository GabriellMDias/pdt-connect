# Padrão visual de tabelas do PDT Connect

A referência é a tabela renderizada pelo construtor de dashboards. Os estilos ficam em `apps/web/src/components/table/table-appearance.ts`, compartilhados pelo dashboard e pelo detalhamento do resultado diário. O `SimpleTable` também usa essas cores, cabeçalho e separadores como valores padrão; configurações explícitas de telas existentes continuam prevalecendo.

O padrão usa texto de 14 px, cabeçalho neutro, separadores horizontais discretos, alternância suave de fundo, suporte aos temas claro e escuro e filtros compactos à direita do título da coluna. Grades detalhadas usam linhas de 40 px e texto truncado, com acesso ao conteúdo completo por duplo clique. Exportações ficam acima da área de rolagem, alinhadas à direita, e totais usam o rodapé fixo.

Para grades com larguras independentes e rolagem interna, use `pdtTableAppearance` e forneça `width` em cada coluna. O contêiner pai deve ter altura delimitada e layout flexível:

```tsx
<div className="flex h-[480px] min-h-0 min-w-0 flex-col gap-1">
  <SimpleTable
    {...pdtTableAppearance}
    columns={columns}
    data={rows}
    stickyHeader
    virtualizeLocalRows={{ estimateSize: 40, overscan: 6 }}
  />
</div>
```

Em consultas remotas, use `virtualRows` com o cache e a paginação pertencendo à tela. Em dados já carregados, `virtualizeLocalRows` conserva a ordenação e a exportação do conjunto inteiro. Para conteúdo completo por duplo clique, configure `expandOnDblClick` e, em células JSX, `fullFormatter`.

Informe `ariaLabel` para identificar a tabela. Para expandir um registro, controle a seleção por identificador no consumidor e passe `rowDetail`. Retorne `null` para registros recolhidos. O componente mede a linha e seu detalhe juntos, inclusive com virtualização. No botão de expansão, exponha `aria-expanded` e um nome acessível que identifique o registro.

Filtros locais usam `ColumnMultiSelectFilter` com `triggerVariant="icon"` em `headerAction`; listas grandes de opções são virtualizadas e o menu usa um portal para evitar cortes na rolagem. Filtros remotos dos dashboards usam o mesmo `TableColumnFilterButton`, com seu carregamento de valores e aplicação de filtros existentes.

Tabelas HTML e estilos próprios de outras telas devem ser adaptados ao padrão ao serem revisados, preservando seus agrupamentos, ações e regras de negócio. A matriz principal do resultado diário mantém sua organização contábil; esta alteração padroniza seu detalhamento.
