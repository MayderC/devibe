import type { Patch } from './diff.ts'

export interface Evidence {
  file: string
  start: number
  focus: number
  lines: string[]
}

export interface Step {
  title: string
  explanation: string
  effect: string
  before?: Evidence
  after?: Evidence
  provenance?: 'extracted' | 'inferred' | 'unknown'
}

export interface FlowStep extends Step {
  symbol: string
  icon: string
  change: string
  call?: { from: CallSymbol; to: CallSymbol }
}

export type SymbolKind = 'function' | 'method' | 'class' | 'module' | 'database' | 'network' | 'symbol'

export interface CallSymbol {
  id: string
  label: string
  kind: SymbolKind
}

export type Layer = 'web' | 'api' | 'data' | 'error'

export interface Place {
  title: string
  role: string
  change: string
}

export interface Detail {
  id: string
  layer: Layer
  label: string
  kind: string
  step: number
  item: Step
}

export interface Criterion {
  id: string
  label: string
  step: number
  pending?: { title: string; explanation: string }
}

export interface RevisionChoice {
  value: string
  label: string
}

export type ComparisonPicker =
  | { kind: 'git'; base: string; head: string; refs: RevisionChoice[]; history: RevisionChoice[] }
  | { kind: 'demo'; base: string; head: string; history: RevisionChoice[]; forward: Patch[]; reverse: Patch[] }

export interface AtlasCase {
  project: string
  area: string
  title: string
  summary: string
  base: string
  head: string
  environment: 'demo' | 'local'
  diff: { title: string; explanation: string; files: string[] }
  review: { title: string; description: string; criteria: Criterion[] }
  labels: { request: string; database: string; response: string }
  places: Record<Layer, Place>
  flow: FlowStep[]
  error: Step
  details: { call: Detail[]; symbol: Detail[] }
  graph?: { selected: string; entries: { id: string; label: string; file: string }[] }
  hasPatches?: boolean
  comparison?: ComparisonPicker
}
