export const databaseStores = {
  api: 'API · PostgreSQL',
  integration: 'Integração · PostgreSQL',
  mobile: 'Mobile · SQLite',
  display: 'PDT Display · SQLite',
} as const

export type DocumentationTable = {
  store: keyof typeof databaseStores
  schema: string
  name: string
  domain: string
  description: string
  owner: string
  classification: string
  columnCount: number
  reference: { file: string; anchor: string }
}

export const tablesRoute = '/docs/database/tables'

export function tableRoute(table: Pick<DocumentationTable, 'store' | 'schema' | 'name'>) {
  return tablesRoute + '/' + [table.store, table.schema, table.name].map(encodeURIComponent).join('/')
}
