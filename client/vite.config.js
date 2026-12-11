import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

const DEMO_BASE = '/SHARLOCK/'
const DEMO_SHIMS = fileURLToPath(new URL('./src/demo/shims', import.meta.url))
const CLIENT_SRC = fileURLToPath(new URL('./src/', import.meta.url))
const SERVER_SRC = fileURLToPath(new URL('../server/src/', import.meta.url))

// absolute public paths in source text gain the github pages base; import sources are skipped
// and the vue plugin leaves absolute template urls as plain strings in demo mode
const IMPORT_SOURCE = '(?<!(?:from|import)\\s*)'
const PUBLIC_PATHS = new RegExp(`${IMPORT_SOURCE}(["'\`])\\/(audio|images|hub)\\/`, 'g')
const PUBLIC_INTERIORS = new RegExp(`${IMPORT_SOURCE}(["'\`])\\/interiors(?=[/"'\`])`, 'g')

function demoPublicPaths() {
  return {
    name: 'sharlock-demo-public-paths',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0]
      if (!/\.(?:js|vue|ts)$/.test(file)) return null
      if (!file.startsWith(CLIENT_SRC) && !file.startsWith(SERVER_SRC)) return null
      const next = code
        .replace(PUBLIC_PATHS, `$1${DEMO_BASE.slice(0, -1)}/$2/`)
        .replace(PUBLIC_INTERIORS, `$1${DEMO_BASE.slice(0, -1)}/interiors`)
      return next === code ? null : { code: next, map: null }
    },
  }
}

function demoStaticHost() {
  let outDir = ''
  return {
    name: 'sharlock-demo-static-host',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      // github pages serves 404.html for unknown paths; .nojekyll keeps _-prefixed assets
      mkdirSync(outDir, { recursive: true })
      copyFileSync(resolve(outDir, 'index.html'), resolve(outDir, '404.html'))
      writeFileSync(resolve(outDir, '.nojekyll'), '')
    },
  }
}

export default defineConfig(({ mode }) => {
  // server settings stay in the build process, outside the client bundle
  const env = {
    ...loadEnv(mode, fileURLToPath(new URL('../server', import.meta.url)), ''),
    ...loadEnv(mode, fileURLToPath(new URL('..', import.meta.url)), ''),
  }
  const origin = new URL(process.env.CLIENT_ORIGIN || env.CLIENT_ORIGIN || 'http://localhost:5173')
  const apiPort = process.env.PORT || env.PORT || '3000'
  const isDemo = mode === 'demo'

  return {
    // e2e passes its own cache so a running dev client keeps its prebundled deps
    ...(process.env.SHARLOCK_VITE_CACHE_DIR
      ? { cacheDir: process.env.SHARLOCK_VITE_CACHE_DIR }
      : {}),
    ...(isDemo ? { base: DEMO_BASE } : {}),
    plugins: [
      isDemo ? vue({ template: { transformAssetUrls: { includeAbsolute: false } } }) : vue(),
      ...(isDemo ? [demoPublicPaths(), demoStaticHost()] : []),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        ...(isDemo
          ? {
              'node:crypto': `${DEMO_SHIMS}/crypto.js`,
              crypto: `${DEMO_SHIMS}/crypto.js`,
              mongoose: `${DEMO_SHIMS}/mongoose.js`,
            }
          : {}),
      },
    },
    server: {
      host: origin.hostname === '[::1]' ? '::1' : origin.hostname,
      port: Number(origin.port || 80),
      strictPort: true,
      proxy: { '/api': { target: `http://127.0.0.1:${apiPort}`, ws: true } },
    },
  }
})
