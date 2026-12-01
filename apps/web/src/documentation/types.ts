import type { DocumentationTable } from './database-types'

const openApiMethods = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace'])

type OpenApiOperation = {
  summary?: string
  description?: string
  parameters?: unknown[]
  requestBody?: unknown
  responses?: Record<string, { description?: string; content?: unknown; headers?: unknown }>
  security?: Record<string, string[]>[]
}

export type OpenApi = {
  info: { description?: string }
  paths: Record<string, Record<string, OpenApiOperation>>
  components?: { schemas?: Record<string, unknown> }
}

export function openApiOperations(spec: OpenApi) {
  return Object.entries(spec.paths).flatMap(([route, methods]) =>
    Object.entries(methods).filter(([method]) => openApiMethods.has(method)).map(([method, operation]) => ({
      route, method, operation, id: 'operacao-' + method + route,
    })))
}

export const searchScopes = {
  all: 'Todas as coleções',
  api: 'API',
  database: 'Bancos de dados',
  components: 'Componentes',
  guides: 'Guias e outras coleções',
} as const

export type SearchScope = keyof typeof searchScopes

export function searchScope(value: string | null): SearchScope {
  return value && Object.hasOwn(searchScopes, value) ? value as SearchScope : 'all'
}

export type DocumentationEntry = {
  to: string
  file: string
  title: string
  group: string
  kind: 'markdown' | 'openapi'
  operations?: number
}

export type DocumentationPage = {
  entry: DocumentationEntry
  headings: { id: string; title: string; level: number }[]
  html?: string
  download?: string
  previews?: ComponentPreview[]
  tables?: DocumentationTable[]
  table?: DocumentationTable
}

export type ComponentPreview = {
  id: string
  component: string
  label: string
  source: string
}

export type DocumentationSearchHit = Pick<DocumentationEntry, 'to' | 'title' | 'file' | 'group'> & {
  excerpt: string
}

export type DocumentationSearchResult = {
  total: number
  hits: DocumentationSearchHit[]
}
