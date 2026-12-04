export interface FileChange {
  path: string
  previous?: string
  status: string
}

interface DiffLine {
  kind: 'context' | 'add' | 'remove' | 'note'
  text: string
  before?: number
  after?: number
}

export interface Patch {
  file: FileChange
  hunks: { header: string; lines: DiffLine[] }[]
  summary: string[]
}

export function parseChangedFiles(output: string): FileChange[] {
  const parts = output.split('\0')
  const entries: FileChange[] = []
  for (let i = 0; i < parts.length && parts[i];) {
    const status = parts[i++]
    const first = parts[i++]
    if (/^[RC]/.test(status)) {
      entries.push({ status, previous: first, path: parts[i++] })
    } else {
      entries.push({ status, path: first })
    }
  }
  return entries
}

export function parsePatch(file: FileChange, output: string): Patch {
  const patch: Patch = { file, hunks: [], summary: [] }
  let hunk: Patch['hunks'][number] | undefined
  let before = 0
  let after = 0
  for (const line of output.replace(/\n$/, '').split('\n')) {
    const header = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
    if (header) {
      hunk = { header: line, lines: [] }
      patch.hunks.push(hunk)
      before = Number(header[1])
      after = Number(header[2])
    } else if (!hunk || line.startsWith('diff --git ')) {
      hunk = undefined
      if (/^(Binary files|old mode|new mode|similarity index|rename (?:from|to) )/.test(line)) patch.summary.push(line)
    } else if (line.startsWith('+')) {
      hunk.lines.push({ kind: 'add', after: after++, text: line.slice(1) })
    } else if (line.startsWith('-')) {
      hunk.lines.push({ kind: 'remove', before: before++, text: line.slice(1) })
    } else if (line.startsWith(' ')) {
      hunk.lines.push({ kind: 'context', before: before++, after: after++, text: line.slice(1) })
    } else if (line.startsWith('\\')) {
      hunk.lines.push({ kind: 'note', text: line })
    }
  }
  return patch
}

export function snapshotPatch(path: string, before: string, after: string): Patch {
  const split = (text: string) => text ? text.replace(/\r?\n$/, '').split(/\r?\n/) : []
  const left = split(before)
  const right = split(after)
  let start = 0
  let end = 0
  while (start < Math.min(left.length, right.length) && left[start] === right[start]) start++
  while (end < Math.min(left.length, right.length) - start && left[left.length - end - 1] === right[right.length - end - 1]) end++
  const lines = [
    ...left.slice(0, start).map(line => ` ${line}`),
    ...left.slice(start, left.length - end).map(line => `-${line}`),
    ...right.slice(start, right.length - end).map(line => `+${line}`),
    ...left.slice(left.length - end).map(line => ` ${line}`),
  ]
  return parsePatch({ path, status: 'M' }, [`@@ -${left.length ? 1 : 0},${left.length} +${right.length ? 1 : 0},${right.length} @@`, ...lines].join('\n'))
}
