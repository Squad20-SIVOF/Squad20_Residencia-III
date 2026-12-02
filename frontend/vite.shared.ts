import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const projectRoot = fileURLToPath(new URL('.', import.meta.url))

/**
 * Configuração comum aos dois apps. Cada app tem seu próprio index.html,
 * pasta public, porta e saída de build, mas compartilha `src/`.
 */
export function createAppConfig(app: 'gestor' | 'motorista', port: number) {
  const proxy = {
    '/api': {
      target: 'http://127.0.0.1:3000',
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api(?=\/|$)/, ''),
    },
  }

  return defineConfig({
    root: fileURLToPath(new URL(`./apps/${app}`, import.meta.url)),
    envDir: projectRoot,
    // Os dois servidores podem otimizar dependências ao mesmo tempo.
    cacheDir: fileURLToPath(new URL(`./node_modules/.vite/${app}`, import.meta.url)),
    plugins: [react()],
    resolve: {
      // The apps are rooted under `apps/` while dependencies live at the
      // frontend/workspace root. Keep React and React DOM on one module
      // instance so libraries such as lucide-react share the active hooks
      // dispatcher during Vite development.
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '/src': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    css: {
      preprocessorOptions: {
        scss: {
          silenceDeprecations: [
            'import',
            'global-builtin',
            'color-functions',
            'if-function',
          ],
        },
      },
    },
    server: { port, strictPort: true, host: true, proxy },
    preview: { port, strictPort: true, host: true, proxy },
    build: {
      outDir: fileURLToPath(new URL(`./dist/${app}`, import.meta.url)),
      emptyOutDir: true,
    },
  })
}
