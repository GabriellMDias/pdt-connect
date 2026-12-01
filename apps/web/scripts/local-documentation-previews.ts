import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import type { ComponentPreview } from '../src/documentation/types'

type ComponentMetadata = {
  exports: string[]
  examples?: { label: string; source?: string; export?: string }[]
}

const require = createRequire(import.meta.url)

export function readPreviews(metadataPath: string, gitHubRoot: string) {
  const { components } = JSON.parse(readFileSync(metadataPath, 'utf8')) as {
    components: Record<string, ComponentMetadata>
  }
  const previews = new Map<string, ComponentPreview & { sourceFile: string }>()
  for (const component of Object.values(components)) {
    for (const example of component.examples ?? []) {
      if (!example.source) continue
      const id = example.export ?? ''
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(id) ||
          !/^apps\/web\/test\/components\/[\w-]+\.example\.tsx$/.test(example.source) ||
          previews.has(id)) {
        throw new Error('Demonstração de componente inválida ou duplicada: ' + id)
      }
      previews.set(id, {
        id, component: component.exports[0], label: example.label,
        sourceFile: example.source, source: gitHubRoot + '/blob/main/' + example.source,
      })
    }
  }
  return previews
}

export async function previewResponse(repository: string, preview: ComponentPreview) {
  const { bundleComponentExamples, componentExampleDocument } = require(
    join(repository, 'apps/web/test/components/browser-host.cjs'),
  ) as {
    bundleComponentExamples: (options: { minify: boolean }) => Promise<{ outputFiles: { text: string }[] }>
    componentExampleDocument: () => Promise<string>
  }
  const [bundle, document] = await Promise.all([
    bundleComponentExamples({ minify: true }),
    componentExampleDocument(),
  ])
  const nonce = randomBytes(18).toString('base64')
  const script = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
  const csp = [
    "default-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'self'",
    "style-src 'unsafe-inline'", 'img-src data:', 'sandbox allow-scripts allow-forms', `script-src 'nonce-${nonce}'`,
  ].join('; ')
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Demonstração de componente</title>
</head>
<body data-preview="${preview.id}">
  ${document}
  <script nonce="${nonce}">${script}</script>
</body>
</html>`
  return { html, csp }
}
