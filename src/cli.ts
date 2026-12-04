import { spawn } from 'node:child_process'
import { parseArgs } from 'node:util'
import { openGraphProject } from './graphify.ts'
import { startServer, type InspectionRoutes } from './server.ts'
import { supportDesk } from './support-desk.ts'
import type { AtlasCase } from './model.ts'

interface WorkspacePreset {
  name: string
  open(path: string): Promise<{ atlasCase: AtlasCase } & InspectionRoutes>
}

function openBrowser(url: string) {
  const options = process.platform === 'win32'
    ? { command: 'rundll32.exe', args: ['url.dll,FileProtocolHandler', url] }
    : { command: process.platform === 'darwin' ? 'open' : 'xdg-open', args: [url] }
  const child = spawn(options.command, options.args, { stdio: 'ignore', windowsHide: true })
  child.on('error', () => console.error(`Abre DeVibe en ${url}`))
  child.unref()
}

export async function runCli(preset?: WorkspacePreset) {
  const usage = `Uso:
  devibe demo [--no-browser]
  devibe open [ruta] [--graph archivo.json] [--base ref] [--no-browser]${preset ? `\n  devibe ${preset.name} <ruta> [--no-browser]` : ''}`
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { help: { type: 'boolean', short: 'h' }, 'no-browser': { type: 'boolean' }, graph: { type: 'string' }, base: { type: 'string' } },
  })
  if (values.help) {
    console.log(usage)
    return
  }
  const [command = 'demo', path = '.'] = positionals
  if (!['demo', 'open', preset?.name].includes(command) || positionals.length > 2 || (command === 'demo' && positionals.length > 1)
    || (command !== 'open' && (values.graph !== undefined || values.base !== undefined))) {
    throw new Error(usage)
  }
  if (command === 'open') console.log(values.graph ? 'DeVibe · Leyendo grafo y cambios locales…' : 'DeVibe · Extrayendo llamadas con Graphify…')
  const inspection = command === 'open' ? await openGraphProject(path, values)
    : command === preset?.name ? await preset.open(path) : { atlasCase: await supportDesk() }
  const { atlasCase, ...routes } = inspection
  const { server, url } = await startServer(atlasCase, routes)
  console.log(`DeVibe · ${atlasCase.project}`)
  console.log(url)
  console.log('Ctrl+C para cerrar DeVibe.')
  process.once('SIGINT', () => server.close())
  process.once('SIGTERM', () => server.close())
  if (!values['no-browser']) openBrowser(url)
}
