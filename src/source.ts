import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import type { Evidence, RevisionChoice } from './model.ts'
import { parseChangedFiles, parsePatch } from './diff.ts'
import type { FileChange, Patch } from './diff.ts'

const exec = promisify(execFile)

export function excerpt(file: string, source: string, focus: number, start = focus, end = focus): Evidence {
  const lines = source.replace(/\r?\n$/, '').split(/\r?\n/)
  if (start < 1 || start > focus || focus > end || end > lines.length) {
    throw new Error(`No se encontró la referencia ${file}:${focus} en el rango ${start}–${end}.`)
  }
  return { file, start, focus, lines: lines.slice(start - 1, end) }
}

export async function readExample(snapshot: 'before' | 'after', file: 'route.ts' | 'ticket-service.ts') {
  return readFile(new URL(`../examples/support-desk/${snapshot}/${file}`, import.meta.url), 'utf8')
}

export class LocalGitSource {
  readonly root: string

  constructor(path: string) {
    this.root = resolve(path)
  }

  async #git(...args: string[]) {
    try {
      const { stdout } = await exec('git', args, {
        cwd: this.root,
        encoding: 'utf8',
        maxBuffer: 3 * 1024 * 1024,
        windowsHide: true,
      })
      return stdout
    } catch (cause) {
      throw new Error(`Git no pudo ejecutar ${args[0]} en ${this.root}. ${cause instanceof Error ? cause.message : ''}`, { cause })
    }
  }

  async resolve(ref: string) {
    const sha = (await this.#git('rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`)).trim()
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(sha)) throw new Error(`Revisión Git inválida: ${ref}`)
    return sha
  }

  readFile(commit: string, file: string) {
    return this.#git('show', '--no-ext-diff', '--no-textconv', `${commit}:${file}`)
  }

  async topLevel() {
    return (await this.#git('rev-parse', '--show-toplevel')).trim()
  }

  async revisionChoices(): Promise<{ refs: RevisionChoice[]; history: RevisionChoice[] }> {
    const [branches, commits] = await Promise.all([
      this.#git('for-each-ref', '--count=100', '--format=%(refname)%09%(refname:short)', 'refs/heads'),
      this.#git('log', '--first-parent', '-40', '--format=%H%x09%s', 'HEAD', '--'),
    ])
    const choices = (text: string, commit = false) => text.trim().split('\n').filter(Boolean).map(line => {
      const separator = line.indexOf('\t')
      const value = line.slice(0, separator)
      const label = line.slice(separator + 1).trim()
      return { value, label: commit ? `${value.slice(0, 7)} · ${label}` : label }
    })
    return { refs: choices(branches), history: choices(commits, true) }
  }

  async comparison(base: string, head?: string) {
    const revisions = head ? [base, head] : [base]
    const diffFlags = ['--no-ext-diff', '--no-textconv', '--no-color', '--find-renames']
    const files = parseChangedFiles(await this.#git('diff', ...diffFlags, '--name-status', '-z', ...revisions, '--'))
    if (!head) {
      const untracked = (await this.#git('ls-files', '--others', '--exclude-standard', '-z')).split('\0').filter(Boolean)
      for (const path of untracked) files.push({ status: '?', path })
    }
    const entries = new Map(files.map(file => [file.path, file]))
    const snapshots = new Map<string, Promise<Patch>>()
    const read = (path: string) => {
      const file = entries.get(path)
      if (!file) return undefined
      if (file.status === '?') return Promise.resolve({ file, hunks: [], summary: ['Archivo sin seguimiento. Git todavía no lo incluye en el diff.'] })
      let pending = snapshots.get(path)
      if (!pending) {
        pending = this.#patch(diffFlags, revisions, file)
        snapshots.set(path, pending)
      }
      return pending
    }
    return { files, read }
  }

  async #patch(flags: string[], revisions: string[], file: FileChange) {
    const paths = file.previous ? [file.previous, file.path] : [file.path]
    const output = await this.#git('--literal-pathspecs', 'diff', ...flags, '--patch', '--unified=3', ...revisions, '--', ...paths)
    return parsePatch(file, output)
  }
}
