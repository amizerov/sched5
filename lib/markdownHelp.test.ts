import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import {
  HELP_DOCUMENTS,
  HELP_NAVIGATION,
  findHelpDocumentById
} from './helpNavigation.ts'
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

test('AIS overview renders its title, documentation tree and final reference section', () => {
  const markdown = readFileSync('docs/system-overview.md', 'utf8')
  const document = findHelpDocumentById('system-overview')
  assert.ok(document)
  const html = renderMarkdownHelpDocument(markdown, { document })

  assert.match(html, /Технический обзор и архитектура АИС «Расписание»/)
  assert.match(html, /Разделы документации/)
  assert.match(html, /document-link active/)
  assert.match(html, /href="\/help\/roadmap"/)
  assert.match(html, /Предметная модель расписания/)
  assert.match(html, /Связанные документы и исходные файлы/)
  assert.match(html, /<table>/)
})

test('all page help documents use Markdown and render with the common navigation', () => {
  const userGuide = HELP_NAVIGATION.find((group) => group.id === 'user-guide')
  assert.ok(userGuide)
  const helpDocuments = userGuide.documents.filter((document) => document.apiSlug)

  assert.equal(helpDocuments.length, 9)

  for (const document of helpDocuments) {
    const markdown = readFileSync(`docs/${document.file}`, 'utf8')
    const html = renderMarkdownHelpDocument(markdown, { document })

    assert.match(markdown, /^# \S/m, `${document.file} must have a level-one title`)
    assert.match(html, /<aside aria-label="Оглавление">/, `${document.file} must render the sidebar`)
    assert.match(html, /<article><h1 /, `${document.file} must render its title`)
    assert.match(html, /aria-current="page"/, `${document.file} must be active in the tree`)
  }
})

test('documentation catalog and roadmap describe distinct document roles', () => {
  const index = readFileSync('docs/index.md', 'utf8')
  const roadmap = readFileSync('docs/roadmap.md', 'utf8')
  const indexDocument = findHelpDocumentById('index')
  const roadmapDocument = findHelpDocumentById('roadmap')
  assert.ok(indexDocument)
  assert.ok(roadmapDocument)
  const indexHtml = renderMarkdownHelpDocument(index, { document: indexDocument })
  const roadmapHtml = renderMarkdownHelpDocument(roadmap, { document: roadmapDocument })

  assert.match(index, /system-overview\.md/)
  assert.match(index, /user-guide\//)
  assert.match(index, /legacy\//)
  assert.match(indexHtml, /href="\/help\/system-overview"/)
  assert.match(indexHtml, /href="\/help\/user-guide"/)
  assert.match(indexHtml, /href="\/help\/legacy"/)
  assert.match(roadmapHtml, /Дорожная карта развития АИС «Расписание»/)
  assert.match(roadmapHtml, /Текущий приоритет/)
  assert.match(roadmapHtml, /Этапы развития/)
})

test('documentation navigation has unique routes and readable Markdown sources', () => {
  const routes = HELP_DOCUMENTS.map((document) => document.href)
  const ids = HELP_DOCUMENTS.map((document) => document.id)
  const apiSlugs = HELP_DOCUMENTS
    .map((document) => document.apiSlug)
    .filter((slug): slug is string => Boolean(slug))

  assert.equal(new Set(routes).size, routes.length)
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(new Set(apiSlugs).size, apiSlugs.length)

  for (const document of HELP_DOCUMENTS) {
    assert.match(readFileSync(`docs/${document.file}`, 'utf8'), /^# \S/m)
  }
})
