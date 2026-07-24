import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { renderMarkdownHelpDocument } from './markdownHelp.ts'

test('ordered list keeps wrapped continuation lines in one list', () => {
  const html = renderMarkdownHelpDocument(`# Документ

1. Первый пункт продолжается
   на следующей строке;
2. Второй пункт;
3. Третий пункт.
`)

  assert.equal((html.match(/<ol>/g) ?? []).length, 1)
  assert.match(
    html,
    /<ol><li>Первый пункт продолжается на следующей строке;<\/li><li>Второй пункт;<\/li><li>Третий пункт\.<\/li><\/ol>/
  )
})

test('wrapped list items can contain a nested list', () => {
  const html = renderMarkdownHelpDocument(`# Документ

1. Основной пункт:
   - вложенный пункт;
   - ещё один пункт;
2. Следующий основной пункт.
`)

  assert.match(
    html,
    /<ol><li>Основной пункт:<ul><li>вложенный пункт;<\/li><li>ещё один пункт;<\/li><\/ul><\/li><li>Следующий основной пункт\.<\/li><\/ol>/
  )
})
