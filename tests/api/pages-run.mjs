import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import path from 'path'
const out = path.resolve('tests/api/.pages.out.mjs')
await build({ entryPoints: ['tests/api/pages.test.jsx'], bundle: true, platform: 'node', format: 'esm', outfile: out, jsx: 'automatic', external: ['jsdom'], logLevel: 'error',
  define: { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(process.env.API_URL), 'import.meta.env.VITE_SUPABASE_ANON_KEY': '"anon-tidak-dipakai"' },
  banner: { js: "import {createRequire} from 'module'; const require = createRequire(process.cwd() + '/');" } })
const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost' })
for (const k of ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'MutationObserver', 'localStorage', 'sessionStorage', 'Event', 'CustomEvent'])
  Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true
await import(out)
