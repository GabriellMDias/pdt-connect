import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { localDocumentation } from './scripts/local-documentation'

const currentDir = dirname(fileURLToPath(import.meta.url))
const rootPackagePath = resolve(currentDir, '../../package.json')
const rootPackage = JSON.parse(readFileSync(rootPackagePath, 'utf8')) as {
  version?: string
}
const appVersion = rootPackage.version ?? '0.0.0'

export default defineConfig(({ command, mode, isPreview }) => {
  const devServer = command === 'serve' && !isPreview
  const docsOnly = mode === 'documentation'
  if (docsOnly && !devServer) {
    throw new Error('Use pnpm docs:serve para abrir a documentação local.')
  }
  const portal = devServer && (mode === 'development' || mode === 'documentation') ? mode : false
  const fs = { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/docs/**', '**/.temp/**'] }
  return {
    plugins: [react(), localDocumentation(resolve(currentDir, '../..'), portal)],
    appType: docsOnly ? 'custom' : undefined,
    optimizeDeps: portal ? {
      entries: docsOnly ? ['src/documentation/main.tsx'] : ['index.html', 'src/documentation/main.tsx'],
    } : undefined,
    envDir: docsOnly ? false : undefined,
    define: {
      'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
    },
    server: docsOnly ? {
      host: '127.0.0.1',
      strictPort: true,
      cors: false,
      fs,
    } : {
      fs,
      proxy: {
        '/api': {
          target: 'http://localhost:4495', // URL da sua API
          changeOrigin: true,
          secure: false,
        },
      },
    },
  }
})
