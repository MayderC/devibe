import { execFile } from 'node:child_process'
import { access, mkdtemp, readFile, realpath, rm, stat } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import type { AtlasCase, CallSymbol, Evidence, FlowStep, SymbolKind } from './model.ts'
import { excerpt, LocalGitSource } from './source.ts'

const exec = promisify(execFile)

interface SymbolNode extends CallSymbol {
  file?: string
}

const declaredKinds: ReadonlySet<unknown> = new Set(['function', 'method', 'class', 'module', 'database', 'network'])

function symbolKind(label: string, declared: unknown): SymbolKind {
  if (declaredKinds.has(declared)) return declared as SymbolKind
  if (/^(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\//i.test(label)) return 'database'
  if (/^https?:\/\//i.test(label)) return 'network'
  if (/^(?:[\w$]+)?\.[\w$]+\(\)$/.test(label)) return 'method'
  if (/^[\w$]+\(\)$/.test(label)) return 'function'
  if (/\.[cm]?[jt]sx?$|\.(?:py|rs|go|java|rb|php|cpp|cs)$/i.test(label)) return 'module'
  return 'symbol'
}

interface CallEdge {
  source: string
  target: string
  file?: string
  line?: number
  provenance: NonNullable<FlowStep['provenance']>
}

export function parseGraph(value: unknown) {
  if (!value || typeof value !== 'object' || !('nodes' in value) || !('links' in value) || !Array.isArray(value.nodes) || !Array.isArray(value.links)) {
    throw new Error('El grafo debe contener los campos nodes y links de Graphify.')
  }
  const nodes = new Map<string, SymbolNode>()
  for (const node of value.nodes) {
    if (!node || typeof node.id !== 'string' || typeof node.label !== 'string') continue
    nodes.set(node.id, { id: node.id, label: node.label, kind: symbolKind(node.label, node.kind ?? node.type), file: typeof node.source_file === 'string' ? node.source_file : undefined })
  }
  const outgoing = new Map<string, CallEdge[]>()
  for (const edge of value.links) {
    if (!edge || edge.relation !== 'calls' || !nodes.has(edge.source) || !nodes.has(edge.target)) continue
    const location = typeof edge.source_location === 'string' ? /^L(\d+)\b/.exec(edge.source_location) : null
    const provenance = edge.confidence === 'EXTRACTED' ? 'extracted' : edge.confidence === 'INFERRED' ? 'inferred' : 'unknown'
    const entry: CallEdge = { source: edge.source, target: edge.target, file: typeof edge.source_file === 'string' ? edge.source_file : undefined, line: location ? Number(location[1]) : undefined, provenance }
    const relations = outgoing.get(entry.source) ?? []
    relations.push(entry)
    outgoing.set(entry.source, relations)
  }
  return { nodes, outgoing }
}

async function extract(root: string) {
  const installed = join(homedir(), '.local', 'bin', process.platform === 'win32' ? 'graphify.exe' : 'graphify')
  const executable = process.env.ATLAS_GRAPHIFY || await access(installed).then(() => installed, () => process.platform === 'win32' ? 'graphify.exe' : 'graphify')
  const tempRoot = resolve(tmpdir())
  const temp = await mkdtemp(join(tempRoot, 'atlas-graph-'))
  try {
    await exec(executable, ['extract', '.', '--code-only', '--out', temp], {
      cwd: root, env: { ...process.env, GRAPHIFY_BACKEND: 'none' }, windowsHide: true, maxBuffer: 4 * 1024 * 1024,
    })
    return await readFile(join(temp, 'graphify-out', 'graph.json'), 'utf8')
  } catch (cause) {
    const detail = cause instanceof Error ? ` ${cause.message}` : ''
    throw new Error(`Graphify Labs no pudo extraer el código. Instala la CLI con uv tool install graphifyy, indica ATLAS_GRAPHIFY o usa --graph con un grafo existente.${detail}`, { cause })
  } finally {
    if (dirname(temp) === tempRoot && basename(temp).startsWith('atlas-graph-')) await rm(temp, { recursive: true, force: true })
  }
}

function inside(root: string, file: string) {
  const path = relative(root, resolve(root, file))
  return path && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path) ? path.replaceAll(sep, '/') : undefined
}

export async function openGraphProject(path: string, options: { graph?: string; base?: string } = {}) {
  const root = await realpath(await new LocalGitSource(path).topLevel())
  const git = new LocalGitSource(root)
  const base = await git.resolve(options.base ?? 'HEAD')
  const graphFile = options.graph ? resolve(options.graph) : undefined
  const graphFolder = graphFile ? dirname(graphFile) : undefined
  const referenceRoot = graphFolder && basename(graphFolder) === 'graphify-out' ? dirname(graphFolder) : root
  const sourcePath = (file: string) => inside(root, resolve(referenceRoot, file)) ?? inside(root, file)
  const [raw, comparison, revisions] = await Promise.all([
    graphFile ? readFile(graphFile, 'utf8') : extract(root), git.comparison(base), git.revisionChoices(),
  ])
  const { nodes, outgoing } = parseGraph(JSON.parse(raw.replace(/^\uFEFF/, '')))
  const changed = new Map(comparison.files.map(file => [file.path, file]))
  const entries = [...outgoing].map(([id, edges]) => {
    const node = nodes.get(id)!
    const file = node.file ? sourcePath(node.file) ?? '' : ''
    return { id, label: node.label, file, count: edges.length }
  }).sort((a, b) => Number(changed.has(b.file)) - Number(changed.has(a.file)) || b.count - a.count || a.label.localeCompare(b.label))
  const snapshots = new Map<string, Promise<string | undefined>>()

  async function readWorkingFile(file: string) {
    const real = await realpath(resolve(root, file))
    if (!inside(root, real)) return undefined
    const info = await stat(real)
    if (!info.isFile() || info.size > 2 * 1024 * 1024) return undefined
    const content = await readFile(real, 'utf8')
    return content.includes('\0') ? undefined : content
  }

  async function evidence(edge: CallEdge): Promise<Evidence | undefined> {
    const file = edge.file && sourcePath(edge.file)
    if (!file || !edge.line) return undefined
    if (!snapshots.has(file)) snapshots.set(file, readWorkingFile(file).catch(() => undefined))
    const content = await snapshots.get(file)
    if (!content) return undefined
    const lines = content.replace(/\r?\n$/, '').split(/\r?\n/)
    const focus = edge.line
    if (focus > lines.length) return undefined
    return excerpt(file, content, focus, Math.max(1, focus - 1), Math.min(lines.length, focus + 2))
  }

  async function flow(entry: string): Promise<FlowStep[] | undefined> {
    const direct = outgoing.get(entry)
    if (!direct) return undefined
    const next = direct.flatMap(edge => edge.target === entry ? [] : outgoing.get(edge.target) ?? [])
    const sketch = [...new Set([...direct, ...next])].slice(0, 8)
    return Promise.all(sketch.map(async edge => {
      const from = nodes.get(edge.source)!
      const to = nodes.get(edge.target)!
      const after = await evidence(edge)
      const file = after && changed.get(after.file)
      const patch = file ? await comparison.read(file.path)?.catch(() => undefined) : undefined
      const changedLine = patch?.hunks.some(hunk => hunk.lines.some(line => line.kind === 'add' && line.after === after?.focus))
      const change = changedLine ? 'Línea añadida o editada' : file ? 'Archivo en el diff' : after ? 'Fuera del diff' : 'Sin ubicación verificada'
      const description = `Graphify relaciona ${from.label} con ${to.label}.`
      return {
        title: to.label, symbol: `${from.label} → ${to.label}`, icon: 'arrow-right-left', change,
        explanation: description, effect: `${description} ${change}.`, after, provenance: edge.provenance,
        call: { from: { id: from.id, label: from.label, kind: from.kind }, to: { id: to.id, label: to.label, kind: to.kind } },
      }
    }))
  }

  const selected = entries[0]?.id ?? ''
  const atlasCase: AtlasCase = {
    project: basename(root), area: options.graph ? 'Grafo importado' : 'Graphify local', title: 'Explorar llamadas del repo', environment: 'local',
    summary: 'Hasta ocho conexiones de dos niveles. El grafo muestra relaciones estáticas.', base, head: 'árbol de trabajo',
    diff: { title: 'Cambios locales', explanation: 'Git compara la revisión base con el árbol de trabajo. Cada archivo se puede abrir por separado.', files: comparison.files.map(file => file.path) },
    review: { title: 'Revisión local', description: 'Selecciona una llamada y abre el diff del archivo.', criteria: [] },
    labels: { request: '', database: '', response: '' },
    places: { web: { title: '', role: '', change: '' }, api: { title: '', role: '', change: '' }, data: { title: '', role: '', change: '' }, error: { title: '', role: '', change: '' } },
    flow: (await flow(selected)) ?? [], error: { title: '', explanation: '', effect: '' }, details: { symbol: [], call: [] },
    graph: { entries, selected }, hasPatches: true,
    comparison: { kind: 'git', base: options.base ? base : 'HEAD', head: 'working', ...revisions },
  }
  let activeComparison: { base: string; head: string; result: ReturnType<LocalGitSource['comparison']> } | undefined
  async function resolveComparison(baseRef: string, headRef: string) {
    const [before, after] = await Promise.all([git.resolve(baseRef), headRef === 'working' ? undefined : git.resolve(headRef)])
    if (!activeComparison || activeComparison.base !== before || activeComparison.head !== (after ?? 'working')) {
      activeComparison = { base: before, head: after ?? 'working', result: git.comparison(before, after) }
    }
    const { result } = activeComparison
    try {
      return { before, after: after ?? 'árbol de trabajo', comparison: await result }
    } catch (error) {
      if (activeComparison?.result === result) activeComparison = undefined
      throw error
    }
  }
  return {
    atlasCase, flow,
    async compare(baseRef: string, headRef: string) {
      activeComparison = undefined
      const { before, after, comparison } = await resolveComparison(baseRef, headRef)
      return { before, after, files: comparison.files.map(file => file.path) }
    },
    async patch(file: string, pair?: { base: string; head: string }) {
      return pair ? (await resolveComparison(pair.base, pair.head)).comparison.read(file) : comparison.read(file)
    },
  }
}
