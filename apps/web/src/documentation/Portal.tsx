import { useEffect, useState } from 'react'
import type { DocumentationEntry, DocumentationPage } from './types'
import { openApiMethods } from './types'

const path = window.location.pathname.replace(/\/$/, '')
const query = new URLSearchParams(window.location.search).get('busca')?.trim() ?? ''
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

function normalize(value: string) {
  return value.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '')
}

async function loadDocumentation<T>(endpoint: string, signal: AbortSignal, selectedPath?: string) {
  const url = '/docs/_data/' + endpoint + (selectedPath ? '?path=' + encodeURIComponent(selectedPath) : '')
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
      return <details key={group} open={pages.some(entry => entry.to === path)}>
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

function SearchResults({ entries }: { entries: DocumentationEntry[] }) {
  const terms = normalize(query).split(/\s+/)
  const results = entries.filter(entry => {
    const haystack = normalize([entry.title, entry.file, entry.group].join(' '))
    return terms.every(term => haystack.includes(term))
  }).sort((left, right) => {
    const score = (entry: DocumentationEntry) => normalize(entry.title).includes(normalize(query)) ? 0 : 1
    return score(left) - score(right) || left.title.localeCompare(right.title, 'pt-BR')
  })
  return <>
    <h1>Resultados da busca</h1>
    <p className="docs-muted">{results.length} {results.length === 1 ? 'página encontrada' : 'páginas encontradas'} para <strong>{query}</strong>.</p>
    {results.length ? <ul className="docs-results">
      {results.map(entry => <li key={entry.to}>
        <a href={entry.to}>{entry.title}</a>
        <p>{entry.group} <span aria-hidden="true">·</span> <code>{entry.file}</code></p>
      </li>)}
    </ul> : <p>Procure pelo título, pela coleção ou pelo caminho do arquivo.</p>}
  </>
}

type OpenApiOperation = {
  summary?: string
  description?: string
  parameters?: unknown[]
  requestBody?: unknown
  responses?: Record<string, { description?: string; content?: unknown; headers?: unknown }>
  security?: Record<string, string[]>[]
}
type OpenApi = {
  info: { description?: string }
  paths: Record<string, Record<string, OpenApiOperation>>
  components?: { schemas?: Record<string, unknown> }
}

function Reference({ page }: { page: DocumentationPage }) {
  const [spec, setSpec] = useState<OpenApi | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    loadDocumentation<OpenApi>('reference', controller.signal, page.entry.to)
      .then(result => {
        if (result) setSpec(result)
        else setFailed(true)
      }).catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [page.entry.to])
  return <>
    <h1>{page.entry.title}</h1>
    <p className="docs-muted">{page.entry.operations} operações documentadas para consulta.</p>
    <a className="docs-action" href={page.download} download>Baixar OpenAPI JSON</a>
    {failed && <p role="alert">Não foi possível carregar a especificação.</p>}
    {!spec && !failed && <p role="status">Carregando operações…</p>}
    {spec && <div className="docs-reference">
      {spec.info.description && <p>{spec.info.description}</p>}
      {Object.entries(spec.paths).flatMap(([route, operations]) =>
        Object.entries(operations).filter(([method]) => openApiMethods.includes(method)).map(([method, operation]) =>
          <details key={method + route}>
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
        ))}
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
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      loadDocumentation<DocumentationEntry[]>('index', controller.signal),
      query ? Promise.resolve(null) : loadDocumentation<DocumentationPage>('page', controller.signal, path),
    ]).then(([index, result]) => {
      if (!index) throw new Error('Catálogo indisponível.')
      setEntries(index)
      setPage(result)
      if (result) document.title = result.entry.title + ' | PDT Connect'
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    if (!page || !window.location.hash) return
    const frame = requestAnimationFrame(() => {
      try {
        document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView()
      } catch {
        // An invalid fragment does not prevent the page from opening.
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [page])
  const home = path === '/docs' && !query
  const outline = page?.headings.filter(heading => heading.level >= 2 && heading.level <= 3) ?? []
  return <div className="docs-shell">
    <a className="docs-skip" href="#conteudo">Ir para conteúdo</a>
    <header className="docs-header">
      <a className="docs-brand" href="/docs"><strong>PDT Connect</strong><span>Documentação</span></a>
      <form className="docs-search" role="search" action="/docs">
        <input type="search" name="busca" defaultValue={query} aria-label="Buscar por título ou caminho"
          placeholder="Buscar por título ou caminho" maxLength={120} />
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
          : query ? <SearchResults entries={entries} />
          : !page ? <><h1>Página não encontrada</h1><a href="/docs">Voltar para a documentação</a></>
          : <>
            {!home && <p className="docs-breadcrumb"><a href="/docs">Documentação</a> / {page.entry.group}</p>}
            {home && <section className="docs-intro" aria-label="Acessos rápidos">
              <h1>Documentação do PDT Connect</h1>
              <div className="docs-quick-links">
                {sections.map(section => <a key={section.to} href={section.to}><strong>{section.label}</strong><span>{section.detail}</span></a>)}
              </div>
            </section>}
            {page.entry.kind === 'openapi' ? <Reference page={page} />
              : <article className={home ? 'docs-markdown docs-index' : 'docs-markdown'}
                  dangerouslySetInnerHTML={{ __html: page.html ?? '' }} />}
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
