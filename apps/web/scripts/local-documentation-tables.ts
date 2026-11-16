import type MarkdownIt from 'markdown-it'
import type { Token } from 'markdown-it'
import { tableRoute } from '../src/documentation/database-types'
import type { DocumentationTable } from '../src/documentation/database-types'
import type { DocumentationEntry, DocumentationPage } from '../src/documentation/types'

export function tablePages(
  tables: DocumentationTable[], tokens: Token[], entry: DocumentationEntry,
  headings: DocumentationPage['headings'], markdown: InstanceType<typeof MarkdownIt>,
): DocumentationPage[] {
  return tables.filter(table => table.reference.file === entry.file).map(table => {
    const start = tokens.findIndex(token => token.type === 'heading_open' && token.tag === 'h2' &&
      token.attrGet('id') === table.reference.anchor)
    if (start < 0) throw new Error('Seção da tabela ausente em ' + entry.file + '#' + table.reference.anchor)
    const following = tokens.findIndex((token, index) => index > start && token.type === 'heading_open' && token.tag === 'h2')
    const section = tokens.slice(start + 3, following < 0 ? undefined : following)
    const ids = new Set(section.filter(token => token.type === 'heading_open').map(token => token.attrGet('id')))
    return {
      entry: { ...entry, to: tableRoute(table), title: table.schema + '.' + table.name },
      table, headings: headings.filter(heading => ids.has(heading.id)),
      html: markdown.renderer.render(section, markdown.options, { file: entry.file.slice('docs/'.length) }),
    }
  })
}
