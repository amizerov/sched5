import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import {
  HELP_DOCUMENTS,
  HELP_NAVIGATION,
  findHelpDocumentById,
  resolveHelpDocumentTarget
} from './helpNavigation.ts'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { collectMarkdownHeadings, renderMarkdownHelpDocument } from './markdownHelp.ts'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { MANUAL_OVERRIDE_MASK } from './manual-overrides.ts'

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

test('SQL code blocks use SSMS-like highlighting and an accessible copy button', () => {
  const html = renderMarkdownHelpDocument(`# Документ

\`\`\`sql
-- проверка
DECLARE @id int = 7;
SELECT ISNULL([Name], N'Нет') FROM dbo.Series WHERE id = @id;
\`\`\`
`)

  assert.match(html, /class="code-block sql-code-block"/)
  assert.match(html, /class="sql-comment">-- проверка<\/span>/)
  assert.match(html, /class="sql-keyword">DECLARE<\/span>/)
  assert.match(html, /class="sql-function">ISNULL<\/span>/)
  assert.match(html, /class="sql-string">N&#39;Нет&#39;<\/span>/)
  assert.match(html, /class="copy-code-button"[^>]+aria-label="Скопировать код"/)
  assert.match(html, /class="copy-icon"/)
  assert.match(html, /class="copied-icon"/)
  assert.match(html, /<script src="\/help-code-blocks\.js" defer><\/script>/)
})

test('copy code client script keeps success state for five seconds', () => {
  const script = readFileSync('public/help-code-blocks.js', 'utf8')
  assert.match(script, /navigator\.clipboard\?\.writeText/)
  assert.match(script, /code\.textContent/)
  assert.match(script, /Код скопирован/)
  assert.match(script, /}, 5000\)/)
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

  assert.equal(helpDocuments.length, 12)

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
  assert.match(roadmapHtml, /Реализовано частично/)
})

test('documentation navigation has unique routes and readable Markdown sources', () => {
  const routes = HELP_DOCUMENTS.map((document) => document.href)
  const ids = HELP_DOCUMENTS.map((document) => document.id)
  const files = HELP_DOCUMENTS.map((document) => document.file)
  const apiSlugs = HELP_DOCUMENTS
    .map((document) => document.apiSlug)
    .filter((slug): slug is string => Boolean(slug))

  assert.equal(new Set(routes).size, routes.length)
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(new Set(files).size, files.length)
  assert.equal(new Set(apiSlugs).size, apiSlugs.length)

  for (const document of HELP_DOCUMENTS) {
    const file = `docs/${document.file}`
    assert.equal(existsSync(file), true, `${document.file}: registered file does not exist`)
    assert.match(readFileSync(file, 'utf8'), /^# \S/m, `${document.file}: missing level-one title`)
  }
})

function markdownLinks(markdown: string): string[] {
  const withoutCode = markdown.replace(/^```[\s\S]*?^```\s*$/gm, '')
  return Array.from(withoutCode.matchAll(/(?<!!)\[[^\]]*\]\(([^)\s]+)\)/g), (match) => match[1])
}

test('all registered internal Markdown links and fragments resolve', () => {
  const markdownByFile = new Map(HELP_DOCUMENTS.map((document) => [
    document.file,
    readFileSync(`docs/${document.file}`, 'utf8')
  ]))

  for (const source of HELP_DOCUMENTS) {
    const markdown = markdownByFile.get(source.file) ?? ''
    for (const href of markdownLinks(markdown)) {
      if (/^(?:https?:\/\/|mailto:|tel:)/i.test(href) || href.startsWith('/')) continue

      const rawPath = href.split('#', 1)[0]
      const isDocumentReference = href.startsWith('#')
        || rawPath.endsWith('.md')
        || rawPath.endsWith('/')
        || !/\.[A-Za-z0-9]+$/.test(rawPath)
      if (!isDocumentReference) continue

      const resolved = resolveHelpDocumentTarget(source, href)
      assert.ok(resolved, `${source.file}: unresolved documentation link ${href}`)

      if (resolved.fragment) {
        const targetMarkdown = markdownByFile.get(resolved.document.file) ?? ''
        const headingIds = new Set(collectMarkdownHeadings(targetMarkdown).map((heading) => heading.id))
        const fragment = decodeURIComponent(resolved.fragment)
        assert.ok(
          headingIds.has(fragment),
          `${source.file}: fragment #${fragment} does not exist in ${resolved.document.file}`
        )
      }
    }
  }
})

test('heading IDs use renderer duplicate suffixes', () => {
  const headings = collectMarkdownHeadings('# Документ\n\n## Раздел\n\n## Раздел\n\n## Раздел')
  assert.deepEqual(headings.map((heading) => heading.id), ['документ', 'раздел', 'раздел-2', 'раздел-3'])
})

test('new architecture and integration documents are registered', () => {
  for (const id of ['autoscheduling-v1', 'audience-education-context', 'integrations-index', 'import-principles']) {
    assert.ok(findHelpDocumentById(id), `${id} must be present in HELP_DOCUMENTS`)
  }
})

test('manual override documentation follows MANUAL_OVERRIDE_MASK', () => {
  const markdown = readFileSync('docs/architecture/series-template-behavior.md', 'utf8')
  const descriptions: Record<keyof typeof MANUAL_OVERRIDE_MASK, RegExp> = {
    TIME: /Дата, время начала и время окончания/,
    TEACHERS: /Полный набор преподавателей/,
    GROUPS: /Составы и связанные `audienceIds`/,
    ROOM: /Аудитория и `roomId`/,
    DETAILS: /Дисциплина, тип занятия, комментарий и `lockMask`/,
    CANCELLED: /Изменение состояния отмены/
  }

  for (const [name, value] of Object.entries(MANUAL_OVERRIDE_MASK)) {
    assert.match(markdown, new RegExp('\\\\| ' + value + ' \\\\| `' + name + '` \\\\|'))
    assert.match(markdown, descriptions[name as keyof typeof MANUAL_OVERRIDE_MASK])
  }

  assert.doesNotMatch(markdown, /1\s+[—-]\s+преподаватели/i)
  assert.doesNotMatch(markdown, /16\s+[—-]\s+недели\s*\/\s*пропуски/i)
})
