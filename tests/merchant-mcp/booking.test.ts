import test from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { bookingOperations } from '../../src/server/merchant-mcp/booking-operations'
import { makeServer } from '../../src/server/merchant-mcp/server'

test('booking operations reject incomplete schedules and guest creation', () => {
  assert.equal(bookingOperations.booking_update.schema.safeParse({ id: 'bad' }).success, false)
  assert.equal(bookingOperations.employee_remove.schema.safeParse({ id: crypto.randomUUID() }).success, false)
  assert.equal('booking_create' in bookingOperations, false)
  assert.equal(bookingOperations.employee_save.schema.safeParse({ employee: {
    name: 'A', active: true, serviceIds: null, weeklySchedule: [], dateExceptions: [] } }).success, true)
})
test('MCP negotiates and lists scoped merchant tools over the protocol', async () => {
  const server = makeServer({ user: 'user', token: 'token', grant: 'grant' })
  const client = new Client({ name: 'test', version: '1' })
  const [a,b] = InMemoryTransport.createLinkedPair()
  try {
    await server.connect(a); await client.connect(b)
    const { tools } = await client.listTools()
    assert.ok(tools.some(t => t.name === 'prepare_booking_update'))
    assert.ok(tools.some(t => t.name === 'confirm_change'))
    assert.ok(!tools.some(t => t.name.includes('booking_create')))
  } finally { await client.close(); await server.close() }
})
