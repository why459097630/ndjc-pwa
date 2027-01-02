import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { hash, redirectAllowed, seal, unseal } from '../../src/server/merchant-mcp/security'
import { authorizationMetadata, resourceMetadata } from '../../src/server/merchant-mcp/oauth'

process.env.NDJC_MCP_ORIGIN = 'https://merchant.example'
process.env.NDJC_MCP_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64')
test('OAuth metadata and PKCE helpers use the configured origin', async () => {
  assert.equal((await authorizationMetadata().json()).issuer, 'https://merchant.example')
  assert.equal((await resourceMetadata().json()).resource, 'https://merchant.example/api/mcp')
  assert.equal(hash('abc'), 'ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0')
  assert.equal(redirectAllowed('https://client.example/callback'), true)
  assert.equal(redirectAllowed('http://localhost:1234/callback'), true)
  assert.equal(redirectAllowed('http://evil.example/callback'), false)
  assert.equal(redirectAllowed('https://user@evil.example/callback'), false)
})
test('Supabase sessions are encrypted and tampering is rejected', () => {
  const session = { access_token: 'access', refresh_token: 'refresh' }
  const encrypted = seal(session)
  assert.deepEqual(unseal(encrypted), session)
  assert.throws(() => unseal(encrypted.slice(0, -5) + 'AAAAA'))
})
test('OAuth migration protects tables and serializes refresh claims', async () => {
  const db = new PGlite()
  try {
    await db.exec('create role anon; create role authenticated; create role service_role;')
    await db.exec(await readFile('supabase/migrations/20270102140715_merchant_mcp_oauth.sql', 'utf8'))
    await db.exec(await readFile('supabase/migrations/20270102141112_merchant_mcp_actions.sql', 'utf8'))
    await db.exec("insert into ndjc_mcp_clients values ('client','Test',array['https://client.example/cb'],null,now())")
    await db.exec("insert into ndjc_mcp_grants(client_id,user_id,redirect_uri,challenge,refresh_hash,refresh_expires_at,session_cipher,session_expires_at) values ('client',gen_random_uuid(),'https://client.example/cb','c','hash',now()+interval '1 day','cipher',now()+interval '1 hour')")
    const first = await db.query("select id from ndjc_mcp_claim_refresh('hash','client','lease1')")
    const second = await db.query("select id from ndjc_mcp_claim_refresh('hash','client','lease2')")
    assert.equal(first.rows.length, 1); assert.equal(second.rows.length, 0)
    await db.exec('set role authenticated')
    await assert.rejects(db.query('select * from ndjc_mcp_grants'))
    await assert.rejects(db.query('select * from ndjc_mcp_actions'))
    await assert.rejects(db.query("select * from ndjc_mcp_claim_refresh('hash','client','x')"))
  } finally { await db.close() }
})
