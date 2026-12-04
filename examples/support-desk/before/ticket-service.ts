export interface TicketStore {
  insert(title: string): Promise<{ id: string; title: string }>
}

export async function createTicket(title: string, store: TicketStore) {
  return store.insert(title)
}
