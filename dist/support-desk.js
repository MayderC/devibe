                                                 
import { excerpt, readExample } from './source.js'
import { snapshotPatch } from './diff.js'

export async function supportDesk()                     {
  const [beforeRoute, afterRoute, beforeService, afterService] = await Promise.all([
    readExample('before', 'route.ts'),
    readExample('after', 'route.ts'),
    readExample('before', 'ticket-service.ts'),
    readExample('after', 'ticket-service.ts'),
  ])

  const flow                    = [
    {
      title: 'Recibir el ticket', symbol: 'POST /tickets', icon: 'panels-top-left', change: 'Misma entrada',
      explanation: 'La ruta lee el JSON y requiere un título de tipo texto.',
      effect: 'La comprobación inicial del tipo se conserva.',
      before: excerpt('route.ts', beforeRoute, 4, 3, 7), after: excerpt('route.ts', afterRoute, 4, 3, 7),
    },
    {
      title: 'Validar el título', symbol: 'createTicket(title, store)', icon: 'arrow-right-left', change: 'Validación nueva',
      explanation: 'La ruta llama al servicio. El servicio rechaza títulos vacíos o formados solo por espacios.',
      effect: 'Antes el servicio pasaba directamente al escritor. Ahora comprueba el título antes de hacerlo.',
      before: excerpt('ticket-service.ts', beforeService, 6, 5, 7), after: excerpt('ticket-service.ts', afterService, 6, 5, 10),
    },
    {
      title: 'Guardar el ticket', symbol: 'TicketStore.insert(title)', icon: 'database', change: 'Escritura condicionada',
      explanation: 'El servicio llama a la interfaz de almacenamiento cuando el título supera la validación.',
      effect: 'La llamada a insert sigue presente. El retorno anticipado evita que se ejecute con un título en blanco.',
      before: excerpt('ticket-service.ts', beforeService, 6, 5, 7), after: excerpt('ticket-service.ts', afterService, 10, 5, 11),
    },
    {
      title: 'Responder con el ticket', symbol: 'Response.json(ticket, { status: 201 })', icon: 'messages-square', change: 'Nueva respuesta de error',
      explanation: 'La ruta devuelve 201 con el ticket creado. Si el servicio devuelve null, devuelve 422.',
      effect: 'Un título válido conserva la respuesta 201. Un título en blanco ahora recibe 422.',
      before: excerpt('route.ts', beforeRoute, 10, 9, 10), after: excerpt('route.ts', afterRoute, 13, 9, 13),
    },
  ]
  const error       = {
    title: 'Rechazar el título vacío',
    explanation: 'La validación devuelve null antes de insertar. La ruta responde con 422.',
    effect: 'El mismo cuerpo antes llegaba al escritor y devolvía 201.',
    before: excerpt('route.ts', beforeRoute, 10, 9, 10), after: excerpt('route.ts', afterRoute, 11, 9, 13),
  }
  const changed = [['route.ts', beforeRoute, afterRoute], ['ticket-service.ts', beforeService, afterService]]
    .filter(([, before, after]) => before !== after)

  return {
    project: 'Support Desk', area: 'Tickets', title: 'Crear un ticket', environment: 'demo',
    summary: 'Sigue la solicitud desde la ruta hasta la escritura y su respuesta.', base: 'antes', head: 'después',
    diff: {
      title: 'Validar antes de guardar',
      explanation: 'Un título de solo espacios pasa de guardarse con 201 a recibir 422 sin escritura.',
      files: changed.map(([file]) => file),
    },
    review: {
      title: 'SD-01 · Rechazar tickets con título vacío', description: 'Ticket de ejemplo',
      criteria: [{ id: 'reject', label: 'Devuelve 422', step: 4 }, { id: 'storage', label: 'Protege la escritura', step: 2 }],
    },
    labels: { request: 'POST', database: 'Escribe', response: 'Ver respuesta HTTP' },
    places: {
      web: { title: 'Entrada', role: 'Ruta HTTP', change: 'Misma entrada' },
      api: { title: 'Servicio', role: 'Tickets', change: 'Validación' },
      data: { title: 'Escritura', role: 'Almacenamiento', change: 'Condicionada' },
      error: { title: '422', role: 'Título vacío', change: 'Rechazo' },
    },
    flow,
    error,
    comparison: {
      kind: 'demo', base: 'antes', head: 'después',
      history: [{ value: 'después', label: 'Después · validación' }, { value: 'antes', label: 'Antes · versión inicial' }],
      forward: changed.map(([file, before, after]) => snapshotPatch(file, before, after)),
      reverse: changed.map(([file, before, after]) => snapshotPatch(file, after, before)),
    },
    details: {
      symbol: [
        { id: 'route', label: 'postTicket', kind: 'Función', layer: 'web', step: 0, item: flow[0] },
        { id: 'service', label: 'createTicket', kind: 'Función', layer: 'api', step: 1, item: flow[1] },
        { id: 'store', label: 'TicketStore', kind: 'Interfaz', layer: 'data', step: 2, item: flow[2] },
      ],
      call: [
        { id: 'json', label: 'request.json()', kind: 'Llamada a un método', layer: 'web', step: 0, item: flow[0] },
        { id: 'create', label: 'createTicket()', kind: 'Llamada', layer: 'api', step: 1, item: flow[1] },
        { id: 'insert', label: 'store.insert()', kind: 'Llamada a un método', layer: 'data', step: 2, item: flow[2] },
      ],
    },
  }
}
