import assert from 'node:assert/strict'
import { test } from 'node:test'
import { postTicket as before } from './before/route.ts'
import { postTicket as after } from './after/route.ts'

async function send(handler, body) {
  const writes = []
  const store = {
    async insert(title) {
      writes.push(title)
      return { id: 'ticket-1', title }
    },
  }
  const request = new Request('http://localhost/tickets', { method: 'POST', body })
  const response = await handler(request, store)

  return { status: response.status, body: await response.json(), writes }
}

test('both versions persist a valid title and return 201', async () => {
  const title = 'No puedo acceder'
  const payload = JSON.stringify({ title })
  const expected = { status: 201, body: { id: 'ticket-1', title }, writes: [title] }

  assert.deepEqual(await send(before, payload), expected)
  assert.deepEqual(await send(after, payload), expected)
})

test('the new version rejects a whitespace-only title before inserting', async () => {
  const title = '   '
  const payload = JSON.stringify({ title })

  assert.deepEqual(await send(before, payload), {
    status: 201,
    body: { id: 'ticket-1', title },
    writes: [title],
  })
  assert.deepEqual(await send(after, payload), {
    status: 422,
    body: { error: 'empty_title' },
    writes: [],
  })
})

test('both versions return 400 for malformed JSON without inserting', async () => {
  const expected = { status: 400, body: { error: 'invalid_title' }, writes: [] }

  assert.deepEqual(await send(before, '{'), expected)
  assert.deepEqual(await send(after, '{'), expected)
})
