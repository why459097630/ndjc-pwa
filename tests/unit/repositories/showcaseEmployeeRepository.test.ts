import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EmployeeRepository } from '../../../src/features/feature-showcase-web/repositories/domains/employeeRepository'
import type { ShowcaseEmployee } from '../../../src/contracts/showcase-ui/employees'

const employee: ShowcaseEmployee = {
  id: 'employee-1', version: '2026-12-21T00:00:00Z', name: 'Alex', active: true,
  weeklySchedule: [], dateExceptions: []
}

test('employee removal uses versioned RPCs and reports conflicts and blocked bookings', async () => {
  const requests: { url: string; body: string; store: string; prefer: string }[] = []
  let response: [number, string | null] = [200, '"archive"']
  const repository = new EmployeeRepository({
    requireStoreId: id => id, restUrl: path => 'https://example.invalid/' + path, encodeEq: value => 'eq.' + encodeURIComponent(value),
    httpAuthGet: async () => [200, '[]'],
    httpAuthPost: async (url, body, prefer, store) => { requests.push({ url, body, prefer, store }); return response },
    httpAuthPatch: async () => [500, null], parseObjectArray: body => body ? JSON.parse(body) : []
  })
  assert.equal(await repository.removalPlan('store-1', employee), 'archive')
  await repository.remove('store-1', employee)
  assert.equal(requests[0].url, 'https://example.invalid/rpc/ndjc_employee_removal_plan')
  assert.equal(requests[1].url, 'https://example.invalid/rpc/ndjc_remove_employee')
  assert.deepEqual(JSON.parse(requests[1].body), {
    p_store_id: 'store-1', p_employee_id: employee.id, p_expected_updated_at: employee.version
  })
  assert.equal(requests[1].store, 'store-1')
  response = [409, '{"message":"Employee has changed"}']
  await assert.rejects(repository.remove('store-1', employee), /another device/)
  response = [400, '{"message":"Employee has upcoming appointments"}']
  await assert.rejects(repository.remove('store-1', employee), /upcoming appointments/)
  response = [500, null]
  await assert.rejects(repository.remove('store-1', employee), /Unable to delete/)
  await assert.rejects(repository.remove('store-1', { ...employee, version: null }), /another device/)
})

test('employee list excludes archived records while retaining inactive employees', async () => {
  let url = ''
  const repository = new EmployeeRepository({
    requireStoreId: id => id, restUrl: path => 'https://example.invalid/' + path, encodeEq: value => 'eq.' + value,
    httpAuthGet: async input => { url = input; return [200, '[{"id":"1","name":"Alex","active":false}]'] },
    httpAuthPost: async () => [200, '[]'], httpAuthPatch: async () => [200, '[]'],
    parseObjectArray: body => body ? JSON.parse(body) : []
  })
  const rows = await repository.load('store-1')
  assert.equal(new URL(url).searchParams.get('is_archived'), 'eq.false')
  assert.equal(rows[0].active, false)
})

test('booking history retains archived employee names without making them eligible', async () => {
  let url = ''
  const repository = new EmployeeRepository({
    requireStoreId: id => id, restUrl: path => 'https://example.invalid/' + path, encodeEq: value => 'eq.' + value,
    httpAuthGet: async input => {
      url = input
      return [200, '[{"id":"1","name":"Alex","active":false,"is_archived":true}]']
    },
    httpAuthPost: async () => [200, '[]'], httpAuthPatch: async () => [200, '[]'],
    parseObjectArray: body => body ? JSON.parse(body) : []
  })
  const rows = await repository.load('store-1', true)
  assert.equal(new URL(url).searchParams.has('is_archived'), false)
  assert.equal(rows[0].name, 'Alex')
  assert.equal(rows[0].archived, true)
  assert.equal(rows[0].active, false)
})
