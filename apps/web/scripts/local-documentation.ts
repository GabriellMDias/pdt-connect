import { readFileSync, readdirSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, join, posix, resolve } from 'node:path'
import MarkdownIt, { type Token } from 'markdown-it'
import type { Plugin } from 'vite'
import { openApiOperations, searchScope } from '../src/documentation/types'
import type { DocumentationEntry, DocumentationPage, OpenApi } from '../src/documentation/types'
import { previewResponse, readPreviews } from './local-documentation-previews'
import { indexDocumentation, searchDocumentation } from './local-documentation-search'
import { tablePages } from './local-documentation-tables'
import { tablesRoute } from '../src/documentation/database-types'
import type { DocumentationTable } from '../src/documentation/database-types'

const docsRoute = '/docs'
const dataRoute = '/docs/_data'
const previewRoute = '/docs/_preview/'
const previewsPage = '/docs/components/previews'
const previewMetadata = 'apps/web/components.docs.json'
const gitHubRoot = 'https://github.com/GabriellMDias/pdt-connect'
const require = createRequire(import.meta.url)

function repositoryFiles(directory: string, prefix = ''): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const name = prefix + entry.name
    if (entry.name.startsWith('.')) return []
    if (entry.isDirectory()) return repositoryFiles(join(directory, entry.name), name + '/')
    return entry.isFile() ? [name] : []
  }).sort()
}

function routeFor(file: string) {
  if (file === 'README.md') return docsRoute
  const relative = file.replace(/\/README\.md$|\.md$/g, '')
  return docsRoute + '/' + relative.split('/').map(encodeURIComponent).join('/')
}

function groupFor(file: string) {
  const [first, second] = file.split('/')
  if (first === 'references') {
    return {
      api: 'API',
      database: 'Bancos de dados',
      components: 'Componentes',
    }[second] ?? 'Engenharia'
  }
  return ({
    api: 'API', database: 'Bancos de dados', components: 'Componentes',
    applications: 'Aplicações', operations: 'Operação', features: 'Funcionalidades',
    integrations: 'Integrações', adr: 'Decisões', history: 'Histórico',
    validation: 'Validações',
  } as Record<string, string>)[first] ?? 'Engenharia'
}

function attachment(file: string) {
  return dataRoute + '/file?path=' + encodeURIComponent(file)
}

function inlineText(token: Token) {
  return token.children?.map(child => child.type.endsWith('break') ? ' ' : child.content).join('') || token.content
}

function readCatalog(repository: string) {
  const docs = join(repository, 'docs')
  const previews = readPreviews(join(repository, previewMetadata), gitHubRoot)
  const previewSources = new Map([...previews.values()].map(preview => [preview.sourceFile, preview.id]))
  const files = repositoryFiles(docs)
  const markdown = new Map(files.filter(file => file.endsWith('.md')).map(file => [
    file, readFileSync(join(docs, file), 'utf8'),
  ]))
  const json = new Map(files.filter(file => file.startsWith('references/') && file.endsWith('.json')).map(file => [
    file, readFileSync(join(docs, file), 'utf8'),
  ]))
  const routes = new Map([...markdown.keys()].map(file => [file, routeFor(file)]))
  const tables = JSON.parse(json.get('references/database/tables.json')!) as DocumentationTable[]
  const { slug } = require(join(repository, 'scripts/documentation/links.cjs')) as { slug: (text: string) => string }
  const md = new MarkdownIt({ html: false, linkify: false })
  const renderLink = md.renderer.rules.link_open ?? ((tokens, index, options, _env, renderer) =>
    renderer.renderToken(tokens, index, options))

  md.renderer.rules.link_open = (tokens, index, options, env, renderer) => {
    const token = tokens[index]
    const href = String(token.attrGet('href') ?? '')
    if (/^(https?:\/\/|mailto:)/i.test(href)) return renderLink(tokens, index, options, env, renderer)
    const linkSlot = token.attrIndex('href')
    if (linkSlot >= 0) token.attrs?.splice(linkSlot, 1)
    if (href.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(href)) {
      return renderLink(tokens, index, options, env, renderer)
    }
    const [pathname, fragment] = href.split('#', 2)
    const hash = fragment ? '#' + fragment : ''
    if (!pathname) {
      token.attrSet('href', hash)
      return renderLink(tokens, index, options, env, renderer)
    }
    let decoded: string
    try { decoded = decodeURIComponent(pathname) } catch { return renderLink(tokens, index, options, env, renderer) }
    if (decoded.startsWith('/') || /[\\:]/.test(decoded) || [...decoded].some(char => char.charCodeAt(0) < 32)) {
      return renderLink(tokens, index, options, env, renderer)
    }
    const from = 'docs/' + env?.file
    const target = posix.normalize(posix.join(posix.dirname(from), decoded))
    const relative = target.slice('docs/'.length)
    const example = env?.file === 'references/components/web.md' ? previewSources.get(target) : undefined
    if (example) {
      token.attrSet('href', previewsPage + '?exemplo=' + encodeURIComponent(example))
    } else if (target.startsWith('docs/') && routes.has(relative)) {
      token.attrSet('href', routes.get(relative)! + hash)
    } else if (target.startsWith('docs/') && json.has(relative)) {
      const reference = relative.endsWith('.openapi.json') ? routeFor(relative) : attachment(relative)
      token.attrSet('href', reference)
    } else if (target !== '..' && !target.startsWith('../')) {
      const isDirectory = statSync(join(repository, target), { throwIfNoEntry: false })?.isDirectory()
      const kind = isDirectory ? 'tree' : 'blob'
      token.attrSet('href', gitHubRoot + '/' + kind + '/main/' + target.split('/').map(encodeURIComponent).join('/') + hash)
    }
    return renderLink(tokens, index, options, env, renderer)
  }

  // Keep repo Markdown inert, including raw HTML and embedded remote images.
  md.renderer.rules.image = (tokens, index) => md.utils.escapeHtml(tokens[index].content)

  const pages = new Map<string, DocumentationPage>()
  const entries: DocumentationEntry[] = []
  const searchIndex: ReturnType<typeof indexDocumentation>[] = []
  for (const [file, text] of markdown) {
    const headings: DocumentationPage['headings'] = []
    let body: string[] = []
    const sections: { heading?: DocumentationPage['headings'][number]; lines: string[] }[] = [{ lines: body }]
    const counts = new Map<string, number>()
    const env = { file }
    const tokens = md.parse(text, env)
    for (let index = 0; index < tokens.length; index++) {
      const token = tokens[index]
      if (token.type === 'inline' && tokens[index - 1]?.type !== 'heading_open') {
        body.push(inlineText(token))
      }
      if (token.type !== 'heading_open') continue
      const inline = tokens[index + 1]
      const base = slug(inline.content)
      const count = counts.get(base) ?? 0
      counts.set(base, count + 1)
      const id = base + (count ? '-' + count : '')
      token.attrSet('id', id)
      const heading = { id, title: inlineText(inline), level: Number(token.tag.slice(1)) }
      headings.push(heading)
      if (headings.length > 1 || heading.level !== 1) {
        body = []
        sections.push({ heading, lines: body })
      }
    }
    const entry: DocumentationEntry = {
      to: routes.get(file)!,
      file: 'docs/' + file,
      title: headings.find(heading => heading.level === 1)?.title ?? basename(file, '.md'),
      group: groupFor(file),
      kind: 'markdown',
    }
    if (pages.has(entry.to)) throw new Error('Rotas de documentação duplicadas em ' + entry.to)
    entries.push(entry)
    pages.set(entry.to, {
      entry, headings, html: md.renderer.render(tokens, md.options, env),
      ...(entry.to === previewsPage ? { previews: [...previews.values()] } : {}),
      ...(entry.to === tablesRoute ? { tables } : {}),
    })
    for (const page of tablePages(tables, tokens, entry, headings, md)) {
      if (pages.has(page.entry.to)) throw new Error('Rota de tabela duplicada em ' + page.entry.to)
      pages.set(page.entry.to, page)
    }
    for (const { heading, lines } of sections) {
      searchIndex.push(indexDocumentation(entry, lines.join(' '), heading))
    }
  }
  if ([...pages.values()].filter(page => page.table).length !== tables.length) {
    throw new Error('O catálogo possui tabelas sem referência Markdown.')
  }
  const references = new Map<string, string>()
  for (const [file, source] of json) {
    if (!file.endsWith('.openapi.json')) continue
    const openApi = JSON.parse(source) as OpenApi
    const operations = openApiOperations(openApi)
    const labels: Record<string, string> = {
      'data-dictionary.openapi.json': 'Dicionário de Dados',
      'mobile-device-admin.openapi.json': 'Administração Mobile',
      'mobile-device-credential.openapi.json': 'Credenciais Mobile',
      'display-device.openapi.json': 'Dispositivo Display',
      'display-admin.openapi.json': 'Administração do Display',
      'display-playlist.openapi.json': 'Playlists associadas ao Display',
      'display-media.openapi.json': 'Catálogo de mídias e playlists do Display',
      'display-product-listing-assignment.openapi.json': 'Listas de produtos vinculadas ao Display',
      'display-product-listing-catalog.openapi.json': 'Cadastro de listas de produtos do Display',
      'daily-result-config.openapi.json': 'Cadastro do Resultado Diário',
      'daily-result-consolidation.openapi.json': 'Consolidação do Resultado Diário',
      'daily-result-edit-values.openapi.json': 'Ajustes manuais do Resultado Diário',
      'result-line-details.openapi.json': 'Detalhamento do Resultado Diário',
      'dre-results.openapi.json': 'Apuração do Resultado Diário',
      'display-release.openapi.json': 'Releases do PDT Display',
      'mobile-release.openapi.json': 'Releases do PDT Mobile',
      'cost-centers.openapi.json': 'Centros de custo',
      'cost-center-comparative.openapi.json': 'Comparativo de vendas por centro de custo',
      'snk-api.openapi.json': 'Executor SQL Sankhya',
      'departments.openapi.json': 'Departamentos',
      'stores.openapi.json': 'Lojas',
      'expenses.openapi.json': 'Despesas e pré-despesas',
      'permissions.openapi.json': 'Permissões de usuário',
      'parameters.openapi.json': 'Parâmetros da aplicação',
      'launcher-menu.openapi.json': 'Seções compartilhadas de menu',
      'account.openapi.json': 'Conta do próprio usuário',
      'notifications.openapi.json': 'Notificações e eventos SSE',
    }
    const entry: DocumentationEntry = {
      to: routeFor(file), file: 'docs/' + file, group: 'Contratos OpenAPI', kind: 'openapi',
      title: labels[basename(file)] ?? basename(file, '.openapi.json'),
      operations: operations.length,
    }
    entries.push(entry)
    references.set(entry.to, file)
    pages.set(entry.to, { entry, headings: [], download: attachment(file) })
    searchIndex.push(indexDocumentation(entry, openApi.info.description ?? ''))
    for (const { method, route, operation, id } of operations) {
      searchIndex.push(indexDocumentation(entry, [operation.summary, operation.description].filter(Boolean).join(' '), {
        id, title: method.toUpperCase() + ' ' + route,
      }))
    }
  }
  return { entries, pages, references, json, searchIndex, previews }
}

const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="/favicon.ico">
  <title>Documentação | PDT Connect</title>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/src/documentation/main.tsx"></script>
</body>
</html>`

export function localDocumentation(repository: string, mode: 'development' | 'documentation' | false): Plugin {
  return {
    name: 'pdt-local-documentation',
    generateBundle() {
      const repo = repository.replaceAll('\\', '/')
      for (const moduleId of this.getModuleIds()) {
        const id = moduleId.replaceAll('\\', '/').split('?')[0]
        if (id.startsWith(repo + '/docs/') || id.startsWith(repo + '/apps/web/src/documentation/') ||
            id.startsWith(repo + '/apps/web/test/components/') || id === repo + '/apps/web/test/components.fixture.tsx') {
          this.error('Documentação interna importada no build do produto: ' + id)
        }
      }
    },
    configureServer(server) {
      if (!mode) return
      let catalog: ReturnType<typeof readCatalog> | undefined
      const docs = resolve(repository, 'docs')
      const metadata = resolve(repository, previewMetadata)
      server.watcher.add(docs)
      server.watcher.on('all', (event, file) => {
        const absolute = resolve(file)
        if (absolute !== metadata && !absolute.replaceAll('\\', '/').startsWith(docs.replaceAll('\\', '/') + '/')) return
        if (!['add', 'change', 'unlink'].includes(event)) return
        catalog = undefined
        // Uma edição nos guias não deve descartar rascunhos em abas da aplicação.
        server.ws.send({ type: 'custom', event: 'pdt:documentation-changed' })
      })
      server.middlewares.use((request, response, next) => {
        const address = request.url ?? '/'
        if (!address.startsWith('/') || address.startsWith('//')) return next()
        const url = new URL(address, 'http://localhost')
        const route = url.pathname.replace(/\/$/, '')
        const redirectHome = mode === 'documentation' && route === ''
        if (!redirectHome && route !== docsRoute && !route.startsWith(docsRoute + '/')) return next()
        // O CORS padrão do Vite também permite outras origens locais.
        response.removeHeader('Access-Control-Allow-Origin')
        if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress ?? '')) {
          response.writeHead(403).end()
          return
        }
        if (request.method !== 'GET') {
          response.writeHead(405, { Allow: 'GET' }).end()
          return
        }
        response.setHeader('Cache-Control', 'no-store')
        response.setHeader('X-Content-Type-Options', 'nosniff')
        if (redirectHome) {
          response.writeHead(302, { Location: docsRoute }).end()
          return
        }
        if (!route.startsWith(dataRoute + '/') && !route.startsWith(previewRoute)) {
          void server.transformIndexHtml(url.pathname, html).then(result => {
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(result)
          }).catch(next)
          return
        }
        try {
          catalog ??= readCatalog(repository)
          if (route.startsWith(previewRoute)) {
            const preview = catalog.previews.get(route.slice(previewRoute.length))
            if (!preview) {
              response.writeHead(404).end()
              return
            }
            void previewResponse(repository, preview).then(({ html, csp }) => {
              response.writeHead(200, {
                'Content-Type': 'text/html; charset=utf-8',
                'Content-Security-Policy': csp,
                'Referrer-Policy': 'no-referrer',
              }).end(html)
            }).catch(next)
            return
          }
          const requested = url.searchParams.get('path') ?? ''
          const page = catalog.pages.get(requested)
          let value: string | undefined
          if (route === dataRoute + '/index') value = JSON.stringify(catalog.entries)
          if (route === dataRoute + '/search') {
            const query = url.searchParams.get('busca') ?? ''
            value = JSON.stringify(searchDocumentation(catalog.searchIndex, query, searchScope(url.searchParams.get('escopo'))))
          }
          if (route === dataRoute + '/page' && page) value = JSON.stringify(page)
          if (route === dataRoute + '/reference' && catalog.references.has(requested)) {
            value = catalog.json.get(catalog.references.get(requested)!)
          }
          if (route === dataRoute + '/file' && catalog.json.has(requested)) {
            value = catalog.json.get(requested)
            response.setHeader('Content-Disposition', `attachment; filename="${basename(requested)}"`)
          }
          if (value === undefined) {
            response.writeHead(404).end()
            return
          }
          response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(value)
        } catch (error) {
          next(error)
        }
      })
    },
  }
}
