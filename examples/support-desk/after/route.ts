import { createTicket, type TicketStore } from './ticket-service.ts'

export async function postTicket(request: Request, store: TicketStore): Promise<Response> {
  const body: { title?: unknown } | null = await request.json().catch(() => null)
  if (typeof body?.title !== 'string') {
    return Response.json({ error: 'invalid_title' }, { status: 400 })
  }

  const ticket = await createTicket(body.title, store)
  if (!ticket) {
    return Response.json({ error: 'empty_title' }, { status: 422 })
  }
  return Response.json(ticket, { status: 201 })
}
