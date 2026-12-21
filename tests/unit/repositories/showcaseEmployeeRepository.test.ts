import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EmployeeRepository } from '../../../src/features/feature-showcase-web/repositories/domains/employeeRepository'
import type { ShowcaseEmployee } from '../../../src/contracts/showcase-ui/employees'

const employee: ShowcaseEmployee = {
  id: 'employee-1', version: '2026-12-21T00:00:00Z', name: 'Alex', active: true,
  weeklySchedule: [], dateExceptions: []
}

test('employee archive is scoped to store, id and version and handles conflicts', async () => {
  const requests: { url: string; body: string; store: string; prefer: string }[] = []
  let response: [number, string | null] = [200, '[{"id":"employee-1"}]']
  const repository = new EmployeeRepository({
    requireStoreId: id => id, restUrl: path => 'https://example.invalid/' + path, encodeEq: value => 'eq.' + encodeURIComponent(value),
    httpAuthGet: async () => [200, '[]'], httpAuthPost: async () => [200, '[]'],
    httpAuthPatch: async (url, body, prefer, store) => { requests.push({ url, body, prefer, store }); return response },
    parseObjectArray: body => body ? JSON.parse(body) : []
  })
  await repository.remove('store-1', employee)
  const request = requests[0]
  const url = new URL(request.url)
  assert.equal(url.searchParams.get('store_id'), 'eq.store-1')
  assert.equal(url.searchParams.get('id'), 'eq.employee-1')
  assert.equal(url.searchParams.get('updated_at'), 'eq.' + employee.version)
  assert.equal(url.searchParams.get('is_archived'), 'eq.false')
  assert.deepEqual(JSON.parse(request.body), { active: false, is_archived: true })
  assert.equal(request.store, 'store-1')
  assert.equal(request.prefer, 'return=representation')
  response = [200, '[]']
  await assert.rejects(repository.remove('store-1', employee), /another device/)
  response = [500, null]
  await assert.rejects(repository.remove('store-1', employee), /Unable to delete/)
  await assert.rejects(repository.remove('store-1', { ...employee, version: null }), /another device/)
  assert.equal(requests.length, 3)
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
