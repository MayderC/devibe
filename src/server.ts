import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AtlasCase, FlowStep } from './model.ts'
import type { Patch } from './diff.ts'

const uiPath = new URL('../../../work/atlas-review.html', import.meta.url)
const developmentHighlighterPath = new URL('../node_modules/@highlightjs/cdn-assets/highlight.min.js', import.meta.url)
const anatomyAssets = new Map([
  ['/anatomy.mjs', new URL('./anatomy.mjs', import.meta.url)],
  ['/vendor/anatomy/iso-kit.mjs', new URL('./vendor/anatomy/iso-kit.mjs', import.meta.url)],
])

export function renderPage(atlasCase: AtlasCase, markup: string) {
  const data = JSON.stringify(atlasCase).replaceAll('<', '\\u003c')
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>DeVibe</title>
  <link rel="icon" type="image/svg+xml" href="./devibe.svg">
  <style>
    :root { color-scheme: light dark; }
    :root[data-devibe-theme="light"] { color-scheme: light; }
    :root[data-devibe-theme="dark"] { color-scheme: dark; }
    body { margin: 0; padding: clamp(8px, 2.5vw, 32px); background: light-dark(#eff4db, #141815); }
    #atlas-review { max-width: 1160px; margin: 0 auto; }
    #atlas-review i[data-lucide] { display: inline-grid; place-items: center; font-style: normal; }
    #atlas-review i[data-lucide="route"]::before { content: '↳'; }
    #atlas-review i[data-lucide="hard-drive"]::before { content: '▣'; }
    #atlas-review i[data-lucide="git-commit-horizontal"]::before { content: '⊙'; }
    #atlas-review i[data-lucide="file-code-2"]::before { content: '≡'; }
    #atlas-review i[data-lucide="panels-top-left"]::before { content: '▤'; }
    #atlas-review i[data-lucide="arrow-right-left"]::before { content: '⇄'; }
    #atlas-review i[data-lucide="database"]::before { content: '▱'; }
    #atlas-review i[data-lucide="messages-square"]::before { content: '□'; }
    #atlas-review i[data-lucide="chevron-right"]::before { content: '›'; }
  </style>
</head>
<body>
  <script id="atlas-case-data" type="application/json">${data}</script>
  <script src="./highlight.min.js"></script>
  ${markup}
</body>
</html>`
}

export interface InspectionRoutes {
  flow?: (entry: string) => Promise<FlowStep[] | undefined>
  patch?: (file: string, pair?: { base: string; head: string }) => Promise<Patch | undefined> | undefined
  compare?: (base: string, head: string) => Promise<{ before: string; after: string; files: string[] }>
}

export async function startServer(atlasCase: AtlasCase, inspection: InspectionRoutes = {}) {
  const [viewer, highlighter, brandIcon] = await Promise.all([
    readFile(new URL('./viewer.html', import.meta.url), 'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error
      return readFile(uiPath, 'utf8')
    }),
    readFile(new URL('./highlight.min.js', import.meta.url)).catch(error => {
      if (error.code !== 'ENOENT') throw error
      return readFile(developmentHighlighterPath)
    }),
    readFile(new URL('./devibe.svg', import.meta.url)).catch(error => {
      if (error.code !== 'ENOENT') throw error
      return readFile(new URL('../site/devibe.svg', import.meta.url))
    }),
  ])
  const page = renderPage(atlasCase, viewer)
  const json = JSON.stringify(atlasCase)
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'")
    const sendJson = (code: number, body: unknown) => response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(body))
    const target = new URL(`http://127.0.0.1${request.url?.startsWith('/') ? request.url : '/'}`)
    if (request.method !== 'GET') {
      response.writeHead(405, { Allow: 'GET' }).end()
    } else if (target.pathname === '/') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page)
    } else if (target.pathname === '/highlight.min.js') {
      response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(highlighter)
    } else if (target.pathname === '/devibe.svg') {
      response.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end(brandIcon)
    } else if (anatomyAssets.has(target.pathname)) {
      try {
        const code = await readFile(anatomyAssets.get(target.pathname)!)
        response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(code)
      } catch {
        response.writeHead(404).end()
      }
    } else if (target.pathname === '/api/case') {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(json)
    } else if (['/api/flow', '/api/patch', '/api/comparison'].includes(target.pathname)) {
      const base = target.searchParams.get('base')
      const head = target.searchParams.get('head')
      const pair = base && head ? { base, head } : undefined
      if (!pair && (target.pathname === '/api/comparison' || base !== null || head !== null)) {
        sendJson(400, { error: 'Selecciona las dos revisiones.' })
        return
      }
      try {
        const result = target.pathname === '/api/flow'
          ? await inspection.flow?.(target.searchParams.get('entry') ?? '')
          : target.pathname === '/api/comparison'
            ? await inspection.compare?.(base!, head!)
            : await inspection.patch?.(target.searchParams.get('file') ?? '', pair)
        if (result) sendJson(200, result)
        else sendJson(404, { error: 'Esta selección no está disponible.' })
      } catch {
        sendJson(500, { error: 'DeVibe no pudo leer esta selección. Vuelve a abrir el repositorio y prueba otra vez.' })
      }
    } else {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Ruta no disponible')
    }
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('No se pudo resolver la URL local de DeVibe.')
  return { server, url: `http://127.0.0.1:${address.port}` }
}
