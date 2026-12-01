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
  const documentation = mode === 'documentation'
  if (documentation && (command !== 'serve' || isPreview)) {
    throw new Error('Use pnpm docs:serve para abrir a documentação local.')
  }
  return {
    plugins: [react(), localDocumentation(resolve(currentDir, '../..'), documentation)],
    appType: documentation ? 'custom' : undefined,
    optimizeDeps: documentation ? { entries: ['src/documentation/main.tsx'] } : undefined,
    envDir: documentation ? false : undefined,
    define: {
      'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
    },
    server: documentation ? {
      host: '127.0.0.1',
      strictPort: true,
      cors: false,
      fs: {
        deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/docs/**', '**/.temp/**'],
      },
    } : {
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
