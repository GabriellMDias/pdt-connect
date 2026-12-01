import type { DocumentationEntry, DocumentationSearchResult, SearchScope } from '../src/documentation/types'

function normalize(value: string) {
  return value.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '')
}

function scopeFor(entry: DocumentationEntry): Exclude<SearchScope, 'all'> {
  if (entry.group === 'API' || entry.kind === 'openapi') return 'api'
  if (entry.group === 'Bancos de dados') return 'database'
  if (entry.group === 'Componentes') return 'components'
  return 'guides'
}

export function indexDocumentation(entry: DocumentationEntry, body: string, section?: { id: string; title: string }) {
  const title = section?.title ?? entry.title
  const text = body.normalize('NFC').replace(/\s+/g, ' ').trim()
  return {
    to: section ? entry.to + '#' + encodeURIComponent(section.id) : entry.to,
    title, file: entry.file, group: entry.group,
    scope: scopeFor(entry),
    openApi: entry.kind === 'openapi',
    titleText: normalize(title),
    bodyText: normalize(text),
    metadata: section ? '' : normalize(entry.file + ' ' + entry.group),
    text,
  }
}

type SearchDocument = ReturnType<typeof indexDocumentation>

function excerpt(document: SearchDocument, terms: string[]) {
  const match = terms.map(term => document.bodyText.indexOf(term)).filter(index => index >= 0)
  const start = match.length ? Math.max(0, Math.min(...match) - 48) : 0
  const end = start + 180
  return (start ? '…' : '') + document.text.slice(start, end).trim() + (end < document.text.length ? '…' : '')
}

export function searchDocumentation(documents: SearchDocument[], query: string, scope: SearchScope): DocumentationSearchResult {
  const phrase = normalize(query.slice(0, 120)).trim().replace(/\s+/g, ' ')
  if (!phrase) return { total: 0, hits: [] }
  const terms = phrase.split(' ')
  const matches = documents.flatMap(document => {
    if (scope !== 'all' && document.scope !== scope) return []
    const { titleText, bodyText, metadata } = document
    if (!terms.every(term => titleText.includes(term) || bodyText.includes(term) || metadata.includes(term))) return []

    let rank = 5
    if (titleText === phrase || titleText.endsWith('.' + phrase)) rank = 0
    else if (titleText.includes(phrase)) rank = 1
    else if (terms.every(term => titleText.includes(term))) rank = 2
    else if (bodyText.includes(phrase)) rank = 3
    else if (terms.every(term => titleText.includes(term) || bodyText.includes(term))) rank = 4
    return [{ document, rank }]
  })
  matches.sort((left, right) =>
    left.rank - right.rank ||
    Number(right.document.openApi) - Number(left.document.openApi) ||
    left.document.title.localeCompare(right.document.title, 'pt-BR') ||
    left.document.to.localeCompare(right.document.to, 'pt-BR'))
  return {
    total: matches.length,
    hits: matches.slice(0, 40).map(({ document }) => ({
      to: document.to, title: document.title, file: document.file, group: document.group,
      excerpt: excerpt(document, terms),
    })),
  }
}
