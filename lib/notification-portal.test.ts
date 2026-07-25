import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const source = fs.readFileSync(
  path.join(process.cwd(), 'components', 'InfoCloud.tsx'),
  'utf8'
)

test('global notifications render through document.body and cannot be clipped by page containers', () => {
  assert.match(source, /createPortal\(children,\s*target\)/)
  assert.match(source, /setTarget\(document\.body\)/)
  assert.match(source, /<NotificationPortal>/)
})
