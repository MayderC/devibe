export interface TicketStore {
  insert(title: string): Promise<{ id: string; title: string }>
}

export async function createTicket(title: string, store: TicketStore) {
  if (title.trim() === '') {
    return null
  }

  return store.insert(title)
}
