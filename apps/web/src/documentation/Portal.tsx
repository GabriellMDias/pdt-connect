import { useEffect, useState } from 'react'
import type { ComponentPreview, DocumentationEntry, DocumentationPage, DocumentationSearchResult, OpenApi } from './types'
import { openApiOperations, searchScope, searchScopes } from './types'
import { TableCatalog, TableContext } from './TableCatalog'

const path = window.location.pathname.replace(/\/$/, '')
const params = new URLSearchParams(window.location.search)
const query = params.get('busca')?.trim().slice(0, 120) ?? ''
const scope = searchScope(params.get('escopo'))
const sections = [
  { label: 'Arquitetura', to: '/docs/architecture', detail: 'Fronteiras dos apps, integrações e decisões.' },
  { label: 'Desenvolvimento', to: '/docs/development', detail: 'Ambiente local e comandos de validação.' },
  { label: 'API', to: '/docs/api', detail: 'Rotas, DTOs e contratos OpenAPI.' },
  { label: 'Bancos de dados', to: '/docs/database', detail: 'Tabelas, colunas, relações e migrations.' },
  { label: 'Componentes', to: '/docs/components', detail: 'Catálogo de UI e exemplos dos apps.' },
  { label: 'Operação', to: '/docs/catalog#operação-e-releases', detail: 'Backup, armazenamento, saúde e releases.' },
]
const groupOrder = ['Engenharia', 'API', 'Contratos OpenAPI', 'Bancos de dados', 'Componentes',
  'Aplicações', 'Funcionalidades', 'Integrações', 'Operação', 'Decisões', 'Validações', 'Histórico']

function fragmentTarget() {
  try {
    return document.getElementById(decodeURIComponent(window.location.hash.slice(1)))
  } catch {
    return null
  }
}

async function loadDocumentation<T>(endpoint: string, signal: AbortSignal, parameters?: Record<string, string>) {
  const url = '/docs/_data/' + endpoint + (parameters ? '?' + new URLSearchParams(parameters) : '')
  const response = await fetch(url, { signal })
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Não foi possível carregar a documentação.')
  return response.json() as Promise<T>
}

function Navigation({ entries }: { entries: DocumentationEntry[] }) {
  return <nav aria-label="Coleções de documentação">
    <a className="docs-nav-home" href="/docs" aria-current={path === '/docs' && !query ? 'page' : undefined}>Visão geral</a>
    {groupOrder.map(group => {
      const pages = entries.filter(entry => entry.group === group && entry.to !== '/docs')
        .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
      if (!pages.length) return null
      return <details key={group} open={pages.some(entry => entry.to === path) ||
        (group === 'Bancos de dados' && path.startsWith('/docs/database/tables/'))}>
        <summary>{group}</summary>
        <ul>
          {pages.map(entry => <li key={entry.to}>
            <a href={entry.to} aria-current={entry.to === path && !query ? 'page' : undefined}>{entry.title}</a>
          </li>)}
        </ul>
      </details>
    })}
  </nav>
}

function SearchResults({ result }: { result: DocumentationSearchResult }) {
  const { total, hits } = result
  return <>
    <h1>Resultados da busca</h1>
    <nav className="docs-search-scopes" aria-label="Filtrar resultados">
      {Object.entries(searchScopes).map(([key, label]) =>
        <a key={key} href={'/docs?' + new URLSearchParams({ busca: query, escopo: key })}
          aria-current={key === scope ? 'page' : undefined}>{label}</a>,
      )}
    </nav>
    <p className="docs-muted">
      {total} {total === 1 ? 'resultado encontrado' : 'resultados encontrados'} para <strong>{query}</strong>.
      {total > hits.length && <> Exibindo os {hits.length} primeiros.</>}
    </p>
    {hits.length ? <ul className="docs-results">
      {hits.map(hit => <li key={hit.to}>
        <a href={hit.to}>{hit.title}</a>
        {hit.excerpt && <p>{hit.excerpt}</p>}
        <p>{hit.group} <span aria-hidden="true">·</span> <code>{hit.file}</code></p>
      </li>)}
    </ul> : <p>Tente outro termo ou amplie o filtro para todas as coleções.</p>}
  </>
}

function ComponentPreviews({ previews }: { previews: ComponentPreview[] }) {
  const selected = previews.find(preview => preview.id === params.get('exemplo'))
  return <>
    <nav className="docs-search-scopes" aria-label="Demonstrações de componentes">
      {previews.map(preview => <a key={preview.id} href={'?exemplo=' + encodeURIComponent(preview.id)}
        aria-current={preview === selected ? 'page' : undefined}>{preview.component}</a>)}
    </nav>
    {selected ? <section className="docs-preview" aria-labelledby="preview-title">
      <h2 id="preview-title">{selected.component}</h2>
      <p>{selected.label}. <a href={selected.source}>Ver fonte TSX</a></p>
      <iframe className="docs-preview-frame" title={'Demonstração de ' + selected.component}
        src={'/docs/_preview/' + encodeURIComponent(selected.id)}
        sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" />
    </section> : <p>Selecione um componente para abrir a demonstração.</p>}
  </>
}

function Reference({ page }: { page: DocumentationPage }) {
  const [spec, setSpec] = useState<OpenApi | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    loadDocumentation<OpenApi>('reference', controller.signal, { path: page.entry.to })
      .then(result => {
        if (result) setSpec(result)
        else setFailed(true)
      }).catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [page.entry.to])
  useEffect(() => {
    if (!spec) return
    const showOperation = () => {
      const target = fragmentTarget()
      if (!(target instanceof HTMLDetailsElement)) return
      target.open = true
      target.scrollIntoView()
    }
    showOperation()
    window.addEventListener('hashchange', showOperation)
    return () => window.removeEventListener('hashchange', showOperation)
  }, [spec])
  return <>
    <h1>{page.entry.title}</h1>
    <p className="docs-muted">{page.entry.operations} operações documentadas para consulta.</p>
    <a className="docs-action" href={page.download} download>Baixar OpenAPI JSON</a>
    {failed && <p role="alert">Não foi possível carregar a especificação.</p>}
    {!spec && !failed && <p role="status">Carregando operações…</p>}
    {spec && <div className="docs-reference">
      {spec.info.description && <p>{spec.info.description}</p>}
      {openApiOperations(spec).map(({ route, method, operation, id }) =>
          <details key={id} id={id}>
            <summary><span className="docs-method">{method.toUpperCase()}</span><code>{route}</code>
              {operation.summary && <span className="docs-operation-title">{operation.summary}</span>}
            </summary>
            {operation.description && <p>{operation.description}</p>}
            {operation.security?.length ? <p>Autenticação declarada por {operation.security
              .map(requirement => Object.keys(requirement).join(' + ') || 'acesso anônimo').join(' ou ')}</p> : null}
            {!!operation.parameters?.length && <><h3>Parâmetros</h3><pre>{JSON.stringify(operation.parameters, null, 2)}</pre></>}
            {operation.requestBody !== undefined && <><h3>Corpo da requisição</h3><pre>{JSON.stringify(operation.requestBody, null, 2)}</pre></>}
            <h3>Respostas</h3>
            <ul>
              {Object.entries(operation.responses ?? {}).map(([status, response]) =>
                <li key={status}><strong>{status}</strong> {response.description}
                  {Boolean(response.content || response.headers) && <pre>{JSON.stringify(response, null, 2)}</pre>}
                </li>)}
            </ul>
          </details>,
      )}
      <details>
        <summary>Schemas da especificação</summary>
        <pre>{JSON.stringify(spec.components?.schemas ?? {}, null, 2)}</pre>
      </details>
    </div>}
  </>
}

export function Portal() {
  const [entries, setEntries] = useState<DocumentationEntry[]>([])
  const [page, setPage] = useState<DocumentationPage | null>(null)
  const [result, setResult] = useState<DocumentationSearchResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      loadDocumentation<DocumentationEntry[]>('index', controller.signal),
      query ? null : loadDocumentation<DocumentationPage>('page', controller.signal, { path }),
      query ? loadDocumentation<DocumentationSearchResult>('search', controller.signal, { busca: query, escopo: scope }) : null,
    ]).then(([index, selected, matches]) => {
      if (!index || (query && !matches)) throw new Error('Catálogo indisponível.')
      setEntries(index)
      setPage(selected)
      setResult(matches)
      if (selected) document.title = selected.entry.title + ' | PDT Connect'
      if (matches) document.title = 'Resultados da busca | PDT Connect'
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    if (page?.entry.kind !== 'markdown' || !window.location.hash) return
    const frame = requestAnimationFrame(() => fragmentTarget()?.scrollIntoView())
    return () => cancelAnimationFrame(frame)
  }, [page])
  const home = path === '/docs' && !query
  const outline = page?.headings.filter(heading => heading.level >= 2 && heading.level <= 3) ?? []
  return <div className="docs-shell">
    <a className="docs-skip" href="#conteudo">Ir para conteúdo</a>
    <header className="docs-header">
      <a className="docs-brand" href="/docs"><strong>PDT Connect</strong><span>Documentação</span></a>
      <form className="docs-search" role="search" action="/docs">
        <input type="search" name="busca" defaultValue={query} aria-label="Buscar na documentação"
          placeholder="Buscar na documentação" maxLength={120} />
        {scope !== 'all' && <input type="hidden" name="escopo" value={scope} />}
        <button type="submit">Buscar</button>
      </form>
    </header>
    <div className="docs-layout">
      <aside className="docs-sidebar">
        <details className="docs-mobile-nav"><summary>Explorar documentação</summary><Navigation entries={entries} /></details>
        <div className="docs-desktop-nav"><Navigation entries={entries} /></div>
      </aside>
      <main className="docs-main" id="conteudo" tabIndex={-1}>
        {loading ? <p role="status">Carregando documentação…</p>
          : failed ? <><h1>Documentação indisponível</h1><p role="alert">Recarregue a página para tentar novamente.</p></>
          : result ? <SearchResults result={result} />
          : !page ? <><h1>Página não encontrada</h1><a href="/docs">Voltar para a documentação</a></>
          : <>
            {!home && <p className="docs-breadcrumb"><a href="/docs">Documentação</a> / {page.entry.group}</p>}
            {home && <section className="docs-intro" aria-label="Acessos rápidos">
              <h1>Documentação do PDT Connect</h1>
              <div className="docs-quick-links">
                {sections.map(section => <a key={section.to} href={section.to}><strong>{section.label}</strong><span>{section.detail}</span></a>)}
              </div>
            </section>}
            {page.table && <TableContext table={page.table} />}
            {page.entry.kind === 'openapi' ? <Reference page={page} />
              : <article className={home ? 'docs-markdown docs-index' : 'docs-markdown'}
                  data-table-detail={page.table ? true : undefined}
                  dangerouslySetInnerHTML={{ __html: page.html ?? '' }} />}
            {page.previews && <ComponentPreviews previews={page.previews} />}
            {page.tables && <TableCatalog tables={page.tables} />}
            <footer className="docs-source"><code>{page.entry.file}</code></footer>
          </>}
      </main>
      {outline.length > 0 && <aside className="docs-outline">
        <nav aria-label="Nesta página">
          <p>Nesta página</p>
          <ul>{outline.map(heading => <li key={heading.id} className={heading.level === 3 ? 'nested' : undefined}>
            <a href={'#' + encodeURIComponent(heading.id)}>{heading.title}</a>
          </li>)}</ul>
        </nav>
      </aside>}
    </div>
  </div>
}
