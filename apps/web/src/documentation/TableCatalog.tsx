import { databaseStores, tableRoute, tablesRoute } from './database-types'
import type { DocumentationTable } from './database-types'

function normalize(value: string) {
  return value.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '')
}

export function TableCatalog({ tables }: { tables: DocumentationTable[] }) {
  const params = new URLSearchParams(window.location.search)
  const selectedStore = params.get('banco') ?? ''
  const store = Object.hasOwn(databaseStores, selectedStore) ? selectedStore : ''
  const filter = params.get('filtro')?.trim().slice(0, 120) ?? ''
  const terms = normalize(filter).split(/\s+/)
  const matches = tables.filter(table => {
    const text = normalize([table.schema, table.name, table.domain, table.owner, table.description].join(' '))
    return (!store || table.store === store) && terms.every(term => text.includes(term))
  }).sort((left, right) =>
    left.name.localeCompare(right.name, 'pt-BR') || left.store.localeCompare(right.store))
  const perPage = 24
  const pages = Math.max(1, Math.ceil(matches.length / perPage))
  const requested = Number(params.get('pagina'))
  const page = Math.min(pages, Number.isInteger(requested) && requested > 0 ? requested : 1)
  const visible = matches.slice((page - 1) * perPage, page * perPage)
  const pageLink = (number: number) => tablesRoute + '?' + new URLSearchParams({
    banco: store, filtro: filter, pagina: String(number),
  })

  return <section aria-label="Tabelas documentadas">
    <form className="docs-table-filter" action={tablesRoute}>
      <label htmlFor="table-store">Banco
        <select id="table-store" name="banco" defaultValue={store}>
          <option value="">Todos os bancos</option>
          {Object.entries(databaseStores).map(([key, label]) =>
            <option key={key} value={key}>{label} ({tables.filter(table => table.store === key).length})</option>,
          )}
        </select>
      </label>
      <label htmlFor="table-filter">Tabela, domínio ou significado
        <input id="table-filter" name="filtro" type="search" defaultValue={filter} maxLength={120} />
      </label>
      <button type="submit">Filtrar</button>
    </form>
    <p className="docs-muted">{matches.length} tabelas · {matches.reduce((sum, table) => sum + table.columnCount, 0)} colunas</p>
    {visible.length ? <ul className="docs-results docs-table-catalog">
      {visible.map(table => <li key={tableRoute(table)}>
        <a href={tableRoute(table)}>{table.schema}.{table.name}</a>
        <p>{table.description}</p>
        <p>{databaseStores[table.store]} · {table.domain} · {table.columnCount} colunas</p>
        <p>{table.owner} · {table.classification}</p>
      </li>)}
    </ul> : <p>Nenhuma tabela encontrada. Ajuste os termos ou selecione outro banco.</p>}
    {pages > 1 && <nav className="docs-table-pagination" aria-label="Paginação das tabelas">
      {page > 1 && <a href={pageLink(page - 1)} rel="prev">Anterior</a>}
      <span>Página {page} de {pages}</span>
      {page < pages && <a href={pageLink(page + 1)} rel="next">Próxima</a>}
    </nav>}
  </section>
}

export function TableContext({ table }: { table: DocumentationTable }) {
  const reference = '/docs/' + table.reference.file.slice('docs/'.length).replace(/\.md$/, '') +
    '#' + encodeURIComponent(table.reference.anchor)
  return <>
    <h1 id={table.reference.anchor}>{table.schema}.{table.name}</h1>
    <p className="docs-muted">{databaseStores[table.store]} · {table.domain}</p>
    <nav className="docs-table-pagination" aria-label="Navegação da tabela">
      <a href={tablesRoute + '?banco=' + table.store}>Tabelas deste banco</a>
      <a href={reference}>Referência completa do domínio</a>
    </nav>
  </>
}
