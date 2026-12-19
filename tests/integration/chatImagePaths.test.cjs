const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const Module = require('node:module')
const mod = new Module('chatImagePaths')
mod._compile(ts.transpileModule(fs.readFileSync('src/features/feature-showcase-web/chat/showcaseChatImagePaths.ts','utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,'chatImagePaths.js')
const { chatStoragePath, resolveChatStorageUrl } = mod.exports
test('chat image references use current signed access and keep other images unchanged', () => {
  const base='https://example.supabase.co'
  const publicUrl=base+'/storage/v1/object/public/chat-images/store_000001/guest/a.jpg'
  const signedUrl=base+'/storage/v1/object/sign/chat-images/store_000001/guest/a.jpg?token=old'
  const path='store_000001/guest/a.jpg'
  const urls=new Map([[path,'https://example.supabase.co/signed-new']])
  assert.equal(chatStoragePath(publicUrl,base),path)
  assert.equal(chatStoragePath(signedUrl,base),path)
  assert.equal(resolveChatStorageUrl(publicUrl,base,new Map()),null)
  assert.equal(resolveChatStorageUrl(signedUrl,base,urls),urls.get(path))
  assert.equal(resolveChatStorageUrl('https://other.example/a.jpg',base,urls),'https://other.example/a.jpg')
  assert.equal(chatStoragePath('https://other.example/storage/v1/object/public/chat-images/s/c/a.jpg',base),null)
})
