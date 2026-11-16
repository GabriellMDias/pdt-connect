export const openApiMethods: readonly string[] = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace']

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
}
