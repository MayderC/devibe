import { boxCorners, cylinder, depthOf, fitProjection, iso, pathOf, slabOf, solidSvg } from './vendor/anatomy/iso-kit.mjs'

const cameras = { diagonal: [37, 33, -50], opposite: [53, 33, 50], high: [45, 57, -30] }
const symbols = {
  function: ['Función', 'M15 4H12C10 4 9 6 9 8L7 16C7 18 6 20 4 20H2M5 11H14'],
  method: ['Método', 'M3 5H9V11H3ZM15 13H21V19H15ZM6 11V16H15M14 5H21M14 8H19'],
  class: ['Clase', 'M3 5L12 2L21 5L12 8ZM3 5V14L12 18L21 14V5M12 8V18'],
  module: ['Módulo', 'M3 6H10L12 8H21V19H3ZM3 12H21'],
  database: ['Base de datos', 'M4 6C4 2 20 2 20 6S4 10 4 6ZM4 6V18C4 22 20 22 20 18V6M4 12C4 16 20 16 20 12'],
  network: ['Red', 'M3 8Q12 0 21 8M6 12Q12 6 18 12M9 16Q12 13 15 16M12 19V21'],
  symbol: ['Símbolo', 'M8 5L2 12L8 19M16 5L22 12L16 19M14 4L10 20'],
}

function hasPath(edges, start, target) {
  const pending = [start]
  const visited = new Set()
  while (pending.length) {
    const next = pending.pop()
    if (next === target) return true
    if (visited.has(next)) continue
    visited.add(next)
    for (const edge of edges) if (edge.from.id === next) pending.push(edge.to.id)
  }
  return false
}

export function layoutAnatomy(flow, entry) {
  const edges = flow.flatMap((step, index) => step.call ? [{ ...step.call, index, provenance: step.provenance }] : [])
  const root = edges.find(edge => edge.from.id === entry)?.from
  if (!root) return { nodes: [], edges: [] }

  const nodes = new Map([[entry, { ...root, level: 0 }]])
  for (const level of [1, 2]) {
    for (const { from, to } of edges) {
      if (nodes.get(from.id)?.level === level - 1 && !nodes.has(to.id)) nodes.set(to.id, { ...to, level })
    }
  }
  for (const level of [0, 1, 2]) {
    const column = [...nodes.values()].filter(node => node.level === level)
    column.forEach((node, index) => {
      node.row = index - (column.length - 1) / 2
      node.indices = edges.filter(edge => edge.to.id === node.id || edge.from.id === node.id).map(edge => edge.index)
      node.index = edges.find(edge => level ? edge.to.id === node.id : edge.from.id === node.id).index
    })
  }
  const visible = edges.filter(edge => nodes.has(edge.from.id) && nodes.has(edge.to.id))
  for (const edge of visible) {
    edge.cycle = nodes.get(edge.to.id).level <= nodes.get(edge.from.id).level && hasPath(visible, edge.to.id, edge.from.id)
  }
  return { nodes: [...nodes.values()], edges: visible }
}

function drawGrid(plans, projection) {
  const lowX = Math.min(...plans.map(plan => plan.x)) - 44
  const highX = Math.max(...plans.map(plan => plan.x)) + 44
  const lowY = Math.min(...plans.map(plan => plan.y)) - 44
  const highY = Math.max(...plans.map(plan => plan.y)) + 44
  const line = corners => pathOf(corners.map(corner => iso([...corner, -2], projection)))
  let grid = `<path class="ar-floor" d="${line([[lowX, lowY], [highX, lowY], [highX, highY], [lowX, highY], [lowX, lowY]])}"/>`
  for (let x = lowX + 24; x < highX; x += 24) grid += `<path class="ar-gridline" d="${line([[x, lowY], [x, highY]])}"/>`
  for (let y = lowY + 24; y < highY; y += 24) grid += `<path class="ar-gridline" d="${line([[lowX, y], [highX, y]])}"/>`
  return grid
}

export function renderGraphMap(stage, flow, entry, { view, camera }) {
  const { nodes, edges } = layoutAnatomy(flow, entry)
  if (!nodes.length) return undefined

  const classic = view === 'iso'
  const [azimuth, elevation, slope] = classic ? cameras[camera] ?? cameras.diagonal : [45, 42, 10]
  const angle = azimuth * Math.PI / 180
  const width = 640
  const rows = Math.max(...[0, 1, 2].map(level => nodes.filter(node => node.level === level).length))
  const height = Math.max(classic ? 300 : 280, rows * 73 + 112)
  const plans = nodes.map(node => {
    const across = node.level * 175
    const down = node.row * 112 + node.level * slope
    return { ...node, x: across * Math.sin(angle) + down * Math.cos(angle), y: -across * Math.cos(angle) + down * Math.sin(angle), w: 65, d: 51, r: classic ? 1 : 5 }
  })
  const byId = new Map(plans.map(node => [node.id, node]))
  const points = plans.flatMap(plan => boxCorners(plan, 0, 34))
  const projection = fitProjection(points, width, height, { azimuth, elevation, pad: 64 })
  const svg = stage.querySelector('svg')
  const pins = stage.querySelector('.ar-anatomy-pins')
  const connections = edges.map(({ from, to, index, provenance, cycle }) => {
    const source = byId.get(from.id)
    const target = byId.get(to.id)
    const [sx, sy] = iso([source.x, source.y, 4], projection)
    const [tx, ty] = iso([target.x, target.y, 4], projection)
    const direction = Math.sign(tx - sx) || 1
    const start = [sx + direction * 26, sy]
    const end = [tx - direction * 36, ty]
    const middle = (start[0] + end[0]) / 2
    const route = cycle
      ? source === target
        ? `M ${sx + 20} ${sy} c 48 26 50 -56 13 -42`
        : `M ${start.join(' ')} Q ${middle} ${Math.min(sy, ty) - 94} ${end.join(' ')}`
      : pathOf(classic ? [start, end] : [start, [middle, sy], [middle, ty], end])
    const classes = ['ar-anatomy-edge', provenance !== 'extracted' && 'ar-anatomy-uncertain', cycle && 'ar-anatomy-cycle'].filter(Boolean).join(' ')
    return `<g class="${classes}" data-anatomy-edge="${index}"><path class="ar-anatomy-wire" d="${route}" marker-end="url(#ar-anatomy-arrow)"/><path class="ar-anatomy-hit" data-anatomy-edge="${index}" d="${route}"/></g>`
  }).join('')
  plans.sort((a, b) => depthOf([a.x, a.y, 0], projection) - depthOf([b.x, b.y, 0], projection))
  const objects = plans.map(plan => {
    const kind = Object.hasOwn(symbols, plan.kind) ? plan.kind : 'symbol'
    const base = solidSvg(slabOf(plan, 0, 6, projection, 5, 1), { className: 'ar-anatomy-base' })
    const slab = (w, d, z, h) => solidSvg(slabOf({ ...plan, w, d }, z, h, projection, 5, 1))
    const disk = (z, h) => solidSvg(cylinder(plan.x, plan.y, 20, z, h, projection, 32, 1))
    const [body, top] = {
      function: () => [slab(46, 39, 6, 19) + slab(36, 28, 25, 6), 31],
      method: () => [slab(43, 34, 6, 12) + slab(29, 24, 18, 10), 28],
      class: () => [slab(48, 40, 6, 7) + slab(45, 36, 13, 8) + slab(41, 32, 21, 9), 30],
      module: () => [slab(49, 42, 6, 14) + slab(35, 26, 20, 6), 26],
      database: () => [disk(6, 10) + disk(16, 10) + disk(26, 10), 36],
      network: () => [slab(44, 33, 6, 10) + slab(30, 24, 16, 16), 32],
      symbol: () => [slab(40, 34, 6, 14), 20],
    }[kind]()
    const [x, y] = iso([plan.x, plan.y, top + 4], projection)
    const pictogram = `<g class="ar-anatomy-glyph" transform="translate(${x - 10} ${y - 12}) scale(.83)"><circle cx="12" cy="12" r="15"/><path d="${symbols[kind][1]}"/></g>`
    return `<g class="ar-anatomy-object" data-kind="${kind}" data-anatomy-indices="${plan.indices.join(' ')}" ${plan.level === 0 ? 'data-anatomy-root' : ''}>${base}${body}${pictogram}</g>`
  }).join('')

  stage.style.aspectRatio = `${width} / ${height}`
  stage.dataset.graphView = view
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
  svg.innerHTML = `<defs><marker id="ar-anatomy-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="context-stroke"/></marker></defs>${classic ? drawGrid(plans, projection) : ''}${connections}${objects}`
  pins.replaceChildren(...nodes.map(node => {
    const plan = byId.get(node.id)
    const [x, y] = iso([plan.x, plan.y, 0], projection)
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.step = node.index
    button.dataset.anatomyIndices = node.indices.join(' ')
    button.style.left = `${x / width * 100}%`
    button.style.top = `${(y + 21) / height * 100}%`
    const [kind] = Object.hasOwn(symbols, node.kind) ? symbols[node.kind] : symbols.symbol
    button.title = `${node.label} · ${kind}`
    const caption = document.createElement('strong')
    caption.textContent = node.label
    const role = document.createElement('small')
    role.textContent = node.level === 0 ? `Entrada · ${kind.toLowerCase()}` : kind
    button.append(caption, role)
    if (node.level === 0) button.dataset.anatomyRoot = ''
    return button
  }))
  return edges
}
