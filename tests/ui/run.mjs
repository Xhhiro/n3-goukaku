// Menjalankan uji UI: bundel smoke.jsx dengan Supabase palsu, lalu render di jsdom.
// Jalankan dari akar proyek:  npm run test:ui
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import path from 'path'
const here = path.resolve('tests/ui')
const stub = { name: 'stub', setup(b) { b.onResolve({ filter: /lib\/supabase$/ }, () => ({ path: path.join(here, 'stub-supabase.js') })) } }
await build({ entryPoints: [path.join(here, 'smoke.jsx')], bundle: true, platform: 'node', format: 'esm', outfile: path.join(here, '.out.mjs'),
  jsx: 'automatic', plugins: [stub], external: ['jsdom'], logLevel: 'error',
  banner: { js: "import {createRequire} from 'module'; const require = createRequire(process.cwd() + '/');" } })
const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost' })
for (const k of ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'MutationObserver']) Object.defineProperty(globalThis, k, { value: dom.window[k] ?? dom.window, configurable: true, writable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true
await import(path.join(here, '.out.mjs'))
