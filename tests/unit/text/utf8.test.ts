import assert from 'node:assert/strict'
import { test } from 'node:test'
import { trimToUtf8Bytes, utf8ByteLength } from '../../../src/lib/text/utf8'

test('UTF-8 lengths and truncation preserve code points and original boundaries', () => {
  const cases: Array<[string, number, number, string]> = [
    ['', 0, 0, ''],
    ['abc', 3, 0, ''],
    ['abc', 3, 3, 'abc'],
    ['中文', 6, 4, '中'],
    ['a😀中', 8, 5, 'a😀'],
    ['a😀中', 8, 7, 'a😀'],
    ['e\u0301', 3, 2, 'e'],
    ['\uD800x', 4, 3, '\uD800'],
    ['\uDC00x', 4, 2, '']
  ]

  for (const [value, length, limit, expected] of cases) {
    assert.equal(utf8ByteLength(value), length)
    assert.equal(trimToUtf8Bytes(value, limit), expected)
  }
})
