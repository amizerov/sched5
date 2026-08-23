import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('shared application header always uses the full available width', () => {
  const shell = readFileSync('components/AppShell.tsx', 'utf8')
  const header = readFileSync('components/AppHeader.tsx', 'utf8')

  assert.match(shell, /<AppHeader customContent=\{headerContent\} \/>/)
  assert.doesNotMatch(shell, /<AppHeader contentWidthClassName=/)
  assert.match(header, /w-full max-w-none items-center/)
  assert.doesNotMatch(header, /contentWidthClassName/)
})
