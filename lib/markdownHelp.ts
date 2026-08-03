import {
  HELP_DOCUMENTS,
  HELP_NAVIGATION,
  resolveHelpLink,
  type HelpDocumentDefinition
} from './helpNavigation'

export type MarkdownHeading = {
  level: number
  title: string
  id: string
}

type MarkdownHelpOptions = {
  document?: HelpDocumentDefinition
}

type LinkResolver = (href: string) => string

const keepLink: LinkResolver = (href) => href

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function plainInlineText(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`~]/g, '')
    .trim()
}

export function createMarkdownHeadingId(value: string, usedIds: Map<string, number>): string {
  const base = plainInlineText(value)
    .toLocaleLowerCase('ru-RU')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    || 'section'
  const duplicateNumber = usedIds.get(base) ?? 0
  usedIds.set(base, duplicateNumber + 1)
  return duplicateNumber === 0 ? base : `${base}-${duplicateNumber + 1}`
}

function renderInline(value: string, resolveLink: LinkResolver = keepLink): string {
  const codeTokens: string[] = []
  let rendered = value.replace(/`([^`\n]+)`/g, (_match, code: string) => {
    const index = codeTokens.push(`<code>${escapeHtml(code)}</code>`) - 1
    return `\u0000CODE${index}\u0000`
  })

  rendered = escapeHtml(rendered)
    .replace(
      /\[([^\]]+)\]\(([^)\s]+)\)/g,
      (_match, label: string, href: string) =>
        /^https?:\/\//.test(href)
          ? `<a href="${escapeHtml(resolveLink(href))}" target="_blank" rel="noreferrer">${label}</a>`
          : `<a href="${escapeHtml(resolveLink(href))}">${label}</a>`
    )
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/_([^_\n]+)_/g, '<em>$1</em>')

  return rendered.replace(/\u0000CODE(\d+)\u0000/g, (_match, rawIndex: string) => (
    codeTokens[Number(rawIndex)] ?? ''
  ))
}

function isTableSeparator(value: string): boolean {
  const cells = value.trim().replace(/^\||\|$/g, '').split('|')
  return cells.length > 1 && cells.every((cell) => /^\s*:?-{3,}:?\s*$/.test(cell))
}

function tableCells(value: string): string[] {
  return value.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim())
}

function listMatch(value: string): {
  indent: number
  ordered: boolean
  content: string
} | null {
  const match = value.match(/^(\s*)([-+*]|\d+\.)\s+(.+)$/)
  if (!match) return null
  return {
    indent: match[1].replaceAll('\t', '  ').length,
    ordered: /\d+\./.test(match[2]),
    content: match[3]
  }
}

function renderList(
  lines: string[],
  startIndex: number,
  baseIndent: number,
  resolveLink: LinkResolver
): {
  html: string
  nextIndex: number
} {
  const first = listMatch(lines[startIndex])
  if (!first) return { html: '', nextIndex: startIndex }
  const ordered = first.ordered
  const tag = ordered ? 'ol' : 'ul'
  const items: string[] = []
  let index = startIndex

  while (index < lines.length) {
    const item = listMatch(lines[index])
    if (!item || item.indent < baseIndent || item.ordered !== ordered) break
    if (item.indent > baseIndent) break

    let content = renderInline(item.content, resolveLink)
    index += 1

    while (index < lines.length) {
      const nested = listMatch(lines[index])
      if (nested) {
        if (nested.indent <= baseIndent) break
        const renderedNested = renderList(lines, index, nested.indent, resolveLink)
        content += renderedNested.html
        index = renderedNested.nextIndex
        continue
      }

      const continuation = lines[index]
      if (!continuation.trim()) break

      const continuationIndent = continuation
        .match(/^(\s*)/)?.[1]
        .replaceAll('\t', '  ')
        .length ?? 0
      if (continuationIndent <= baseIndent) break

      content += ` ${renderInline(continuation.trim(), resolveLink)}`
      index += 1
    }

    items.push(`<li>${content}</li>`)
  }

  return {
    html: `<${tag}>${items.join('')}</${tag}>`,
    nextIndex: index
  }
}

function collectHeadings(lines: string[]): MarkdownHeading[] {
  const headings: MarkdownHeading[] = []
  const usedIds = new Map<string, number>()
  let inCodeBlock = false

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inCodeBlock = !inCodeBlock
      continue
    }
    if (inCodeBlock) continue

    const match = line.match(/^(#{1,3})\s+(.+)$/)
    if (!match) continue
    const level = match[1].length
    const title = plainInlineText(match[2])
    headings.push({
      level,
      title,
      id: createMarkdownHeadingId(match[2], usedIds)
    })
  }

  return headings
}

export function collectMarkdownHeadings(markdown: string): MarkdownHeading[] {
  return collectHeadings(markdown.replaceAll('\r\n', '\n').split('\n'))
}

function renderMarkdownBody(
  lines: string[],
  headings: MarkdownHeading[],
  resolveLink: LinkResolver
): string {
  const blocks: string[] = []
  let headingIndex = 0
  let index = 0

  while (index < lines.length) {
    const line = lines[index]
    if (!line.trim()) {
      index += 1
      continue
    }

    const fence = line.match(/^\s*```([\w+-]*)\s*$/)
    if (fence) {
      const language = fence[1]
      const code: string[] = []
      index += 1
      while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) {
        code.push(lines[index])
        index += 1
      }
      if (index < lines.length) index += 1
      blocks.push(
        `<div class="code-block"><div class="code-label">${escapeHtml(language || 'text')}</div>` +
        `<pre><code>${escapeHtml(code.join('\n'))}</code></pre></div>`
      )
      continue
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/)
    if (heading) {
      const metadata = headings[headingIndex]
      const level = heading[1].length
      headingIndex += 1
      blocks.push(
        `<h${level} id="${metadata?.id ?? ''}">` +
        `<a class="heading-anchor" href="#${metadata?.id ?? ''}" aria-label="Ссылка на раздел">#</a>` +
        `${renderInline(heading[2], resolveLink)}</h${level}>`
      )
      index += 1
      continue
    }

    if (/^\s*---+\s*$/.test(line)) {
      blocks.push('<hr>')
      index += 1
      continue
    }

    if (
      line.includes('|')
      && index + 1 < lines.length
      && isTableSeparator(lines[index + 1])
    ) {
      const headers = tableCells(line)
      const rows: string[][] = []
      index += 2
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
        rows.push(tableCells(lines[index]))
        index += 1
      }
      blocks.push(
        '<div class="table-wrap"><table><thead><tr>' +
        headers.map((cell) => `<th>${renderInline(cell, resolveLink)}</th>`).join('') +
        '</tr></thead><tbody>' +
        rows.map((row) => (
          '<tr>' + headers.map((_header, cellIndex) => (
            `<td>${renderInline(row[cellIndex] ?? '', resolveLink)}</td>`
          )).join('') + '</tr>'
        )).join('') +
        '</tbody></table></div>'
      )
      continue
    }

    const list = listMatch(line)
    if (list) {
      const renderedList = renderList(lines, index, list.indent, resolveLink)
      blocks.push(renderedList.html)
      index = renderedList.nextIndex
      continue
    }

    if (/^>\s?/.test(line)) {
      const quote: string[] = []
      while (index < lines.length && /^>\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^>\s?/, ''))
        index += 1
      }
      blocks.push(`<blockquote>${renderInline(quote.join(' '), resolveLink)}</blockquote>`)
      continue
    }

    const paragraph: string[] = [line.trim()]
    index += 1
    while (
      index < lines.length
      && lines[index].trim()
      && !/^(#{1,3})\s+/.test(lines[index])
      && !/^\s*```/.test(lines[index])
      && !/^\s*---+\s*$/.test(lines[index])
      && !listMatch(lines[index])
      && !/^>\s?/.test(lines[index])
      && !(lines[index].includes('|') && index + 1 < lines.length && isTableSeparator(lines[index + 1]))
    ) {
      paragraph.push(lines[index].trim())
      index += 1
    }
    blocks.push(`<p>${renderInline(paragraph.join(' '), resolveLink)}</p>`)
  }

  return blocks.join('\n')
}

function renderLocalToc(headings: MarkdownHeading[]): string {
  const entries = headings.filter((heading) => heading.level >= 2 && heading.level <= 3)
  if (entries.length === 0) return ''

  return (
    '<div class="local-outline"><div class="local-outline-title">На этой странице</div>' +
    entries.map((heading) => (
      `<a class="local-link local-level-${heading.level}" href="#${heading.id}">` +
      `${escapeHtml(heading.title)}</a>`
    )).join('') +
    '</div>'
  )
}

function renderSidebar(headings: MarkdownHeading[], currentDocument?: HelpDocumentDefinition): string {
  if (!currentDocument) {
    return (
      '<div class="toc-kicker">АИС Расписание</div>' +
      '<div class="toc-title">Содержание документа</div>' +
      renderLocalToc(headings)
    )
  }

  return (
    '<a class="docs-home" href="/help">' +
      '<span class="docs-home-mark" aria-hidden="true">Р</span>' +
      '<span><span class="toc-kicker">АИС Расписание</span>' +
      '<span class="toc-title">Документация</span></span>' +
    '</a>' +
    '<nav class="documentation-tree" aria-label="Разделы документации">' +
    HELP_NAVIGATION.map((group) => {
      const isCurrentGroup = group.documents.some((document) => document.id === currentDocument.id)
      return (
        `<details class="nav-group${isCurrentGroup ? ' current-group' : ''}"${isCurrentGroup ? ' open' : ''}>` +
        `<summary>${escapeHtml(group.title)}</summary>` +
        '<div class="nav-documents">' +
        group.documents.map((document) => {
          const isCurrent = document.id === currentDocument.id
          return (
            `<a class="document-link${isCurrent ? ' active' : ''}" href="${document.href}"` +
            `${isCurrent ? ' aria-current="page"' : ''}>${escapeHtml(document.navTitle)}</a>` +
            (isCurrent ? renderLocalToc(headings) : '')
          )
        }).join('') +
        '</div></details>'
      )
    }).join('') +
    '</nav>'
  )
}

function renderBreadcrumbs(currentDocument?: HelpDocumentDefinition): string {
  if (!currentDocument) return ''
  const group = HELP_NAVIGATION.find((candidate) => (
    candidate.documents.some((document) => document.id === currentDocument.id)
  ))
  return (
    '<nav class="breadcrumbs" aria-label="Путь в документации">' +
    '<a href="/help">Документация</a><span aria-hidden="true">/</span>' +
    (group ? `<span>${escapeHtml(group.title)}</span><span aria-hidden="true">/</span>` : '') +
    `<strong>${escapeHtml(currentDocument.navTitle)}</strong></nav>`
  )
}

function renderDocumentPagination(currentDocument?: HelpDocumentDefinition): string {
  if (!currentDocument) return ''
  const index = HELP_DOCUMENTS.findIndex((document) => document.id === currentDocument.id)
  const previous = index > 0 ? HELP_DOCUMENTS[index - 1] : undefined
  const next = index >= 0 && index < HELP_DOCUMENTS.length - 1
    ? HELP_DOCUMENTS[index + 1]
    : undefined
  if (!previous && !next) return ''

  const link = (document: HelpDocumentDefinition, direction: string) => (
    `<a class="pagination-link" href="${document.href}">` +
    `<span>${direction}</span><strong>${escapeHtml(document.navTitle)}</strong></a>`
  )
  return (
    '<nav class="document-pagination" aria-label="Соседние документы">' +
    (previous ? link(previous, '← Предыдущий документ') : '<span></span>') +
    (next ? link(next, 'Следующий документ →') : '<span></span>') +
    '</nav>'
  )
}

export function renderMarkdownHelpDocument(
  markdown: string,
  options: MarkdownHelpOptions = {}
): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const headings = collectHeadings(lines)
  const title = headings[0]?.title ?? 'Документ'
  const resolveLink = options.document
    ? (href: string) => resolveHelpLink(options.document as HelpDocumentDefinition, href)
    : keepLink
  const body = renderMarkdownBody(lines, headings, resolveLink)
  const sidebar = renderSidebar(headings, options.document)
  const breadcrumbs = renderBreadcrumbs(options.document)
  const pagination = renderDocumentPagination(options.document)

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      color-scheme: light;
      --navy: #0b2b50;
      --blue: #2f6f9f;
      --blue-soft: #eef7fd;
      --gold: #a06c00;
      --gold-soft: #fff8df;
      --line: #dbe4ee;
      --muted: #64748b;
      --paper: #ffffff;
      --canvas: #f4f7fa;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      background: var(--canvas);
      color: #334155;
      font: 15px/1.7 -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
    }
    .layout {
      display: grid;
      grid-template-columns: 310px minmax(0, 1fr);
      min-height: 100vh;
    }
    aside {
      position: sticky;
      top: 0;
      height: 100vh;
      overflow-y: auto;
      border-right: 1px solid var(--line);
      background: #fffdf5;
      padding: 22px 18px 32px;
    }
    .toc-kicker {
      display: block;
      color: var(--gold);
      font-size: 11px;
      font-weight: 800;
      letter-spacing: .14em;
      text-transform: uppercase;
    }
    .toc-title {
      display: block;
      margin-top: 2px;
      color: var(--navy);
      font-size: 18px;
      font-weight: 800;
      line-height: 1.3;
    }
    aside a {
      display: block;
      border-left: 2px solid transparent;
      color: #475569;
      padding: 5px 8px;
      text-decoration: none;
      transition: .15s ease;
    }
    aside a:hover {
      border-left-color: #3b82b6;
      background: var(--blue-soft);
      color: var(--navy);
    }
    .docs-home {
      display: flex;
      align-items: center;
      gap: 11px;
      margin: -4px -4px 16px;
      border: 0;
      border-radius: 9px;
      padding: 8px;
    }
    .docs-home:hover { border-left-color: transparent; }
    .docs-home-mark {
      display: grid;
      width: 36px;
      height: 36px;
      flex: 0 0 36px;
      place-items: center;
      border-radius: 9px;
      background: var(--navy);
      color: white;
      font-size: 18px;
      font-weight: 850;
    }
    .documentation-tree {
      border-top: 1px solid #eadfbf;
      padding-top: 7px;
    }
    .nav-group {
      border-bottom: 1px solid #eee6d2;
      padding: 5px 0;
    }
    .nav-group summary {
      cursor: pointer;
      list-style: none;
      border-radius: 7px;
      color: #52657a;
      padding: 7px 8px;
      font-size: 12px;
      font-weight: 850;
      letter-spacing: .035em;
      text-transform: uppercase;
    }
    .nav-group summary::-webkit-details-marker { display: none; }
    .nav-group summary::before {
      display: inline-block;
      width: 16px;
      color: #8aa1b5;
      content: "›";
      font-size: 17px;
      line-height: 10px;
      transition: transform .15s ease;
    }
    .nav-group[open] summary::before { transform: rotate(90deg); }
    .nav-group summary:hover { background: #fff9e8; color: var(--navy); }
    .nav-group.current-group > summary { color: var(--navy); }
    .nav-documents { padding: 2px 0 5px 8px; }
    .document-link {
      margin: 1px 0;
      border-radius: 0 7px 7px 0;
      font-size: 13px;
      line-height: 1.35;
    }
    .document-link.active {
      border-left-color: #3b82b6;
      background: #e8f4fc;
      color: var(--navy);
      font-weight: 800;
    }
    .local-outline {
      margin: 4px 0 8px 10px;
      border-left: 1px solid #cad9e5;
      padding: 3px 0 3px 7px;
    }
    .local-outline-title {
      color: #8797a8;
      padding: 3px 7px 4px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: .06em;
      text-transform: uppercase;
    }
    .local-link {
      border-left: 0;
      padding: 3px 7px;
      color: #64748b;
      font-size: 12px;
      line-height: 1.35;
    }
    .local-link:hover { border-left-color: transparent; }
    .local-level-3 { padding-left: 17px; font-size: 11px; }
    main {
      width: min(1120px, calc(100% - 40px));
      margin: 26px auto 64px;
      border: 1px solid var(--line);
      border-radius: 14px;
      background: var(--paper);
      padding: clamp(24px, 4vw, 56px);
      box-shadow: 0 14px 40px rgba(15, 42, 70, .08);
    }
    .breadcrumbs {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 7px;
      margin: -15px 0 24px;
      border-bottom: 1px solid var(--line);
      padding-bottom: 12px;
      color: #7b8da0;
      font-size: 12px;
    }
    .breadcrumbs a { text-decoration: none; }
    .breadcrumbs strong { color: #52657a; }
    h1, h2, h3 {
      position: relative;
      color: var(--navy);
      line-height: 1.3;
      scroll-margin-top: 18px;
    }
    h1 {
      margin: 42px 0 16px;
      border-bottom: 1px solid var(--line);
      padding-bottom: 12px;
      font-size: clamp(25px, 3vw, 36px);
    }
    h1:first-child { margin-top: 0; }
    h2 { margin: 34px 0 12px; font-size: 24px; }
    h3 { margin: 26px 0 10px; font-size: 18px; }
    .heading-anchor {
      position: absolute;
      right: 100%;
      width: 28px;
      color: #9db8ce;
      opacity: 0;
      text-decoration: none;
    }
    h1:hover .heading-anchor, h2:hover .heading-anchor, h3:hover .heading-anchor {
      opacity: 1;
    }
    p { margin: 10px 0 16px; }
    strong { color: #172f4a; }
    a { color: var(--blue); text-underline-offset: 3px; }
    ul, ol { margin: 10px 0 18px; padding-left: 25px; }
    li { margin: 5px 0; }
    li > ul, li > ol { margin: 5px 0; }
    hr { margin: 34px 0; border: 0; border-top: 1px solid var(--line); }
    code {
      border-radius: 4px;
      background: #edf3f8;
      color: #123a5d;
      padding: 2px 5px;
      font: .9em/1.5 Consolas, "SFMono-Regular", monospace;
    }
    .code-block {
      margin: 16px 0 22px;
      overflow: hidden;
      border: 1px solid #25364a;
      border-radius: 9px;
      background: #0f172a;
      box-shadow: 0 5px 14px rgba(15, 23, 42, .12);
    }
    .code-label {
      border-bottom: 1px solid #334155;
      padding: 6px 14px;
      color: #93c5fd;
      font: 700 11px/1.5 Consolas, monospace;
      text-transform: uppercase;
    }
    pre {
      margin: 0;
      overflow: auto;
      padding: 16px;
      color: #e2e8f0;
      font: 13px/1.6 Consolas, "SFMono-Regular", monospace;
    }
    pre code { background: none; color: inherit; padding: 0; }
    .table-wrap {
      margin: 16px 0 24px;
      overflow: auto;
      border: 1px solid var(--line);
      border-radius: 9px;
    }
    table { width: 100%; border-collapse: collapse; }
    th, td {
      border-bottom: 1px solid var(--line);
      border-right: 1px solid var(--line);
      padding: 10px 12px;
      text-align: left;
      vertical-align: top;
    }
    th:last-child, td:last-child { border-right: 0; }
    tr:last-child td { border-bottom: 0; }
    th {
      position: sticky;
      top: 0;
      background: #f1f6fa;
      color: var(--navy);
      font-size: 13px;
      font-weight: 800;
    }
    tbody tr:nth-child(even) { background: #fbfdff; }
    tbody tr:hover { background: var(--blue-soft); }
    blockquote {
      margin: 16px 0;
      border-left: 4px solid #3b82b6;
      background: var(--blue-soft);
      padding: 12px 16px;
    }
    .document-pagination {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 14px;
      margin-top: 44px;
      border-top: 1px solid var(--line);
      padding-top: 20px;
    }
    .pagination-link {
      display: flex;
      min-width: 0;
      flex-direction: column;
      border: 1px solid var(--line);
      border-radius: 9px;
      padding: 12px 14px;
      text-decoration: none;
      transition: .15s ease;
    }
    .pagination-link:last-child { text-align: right; }
    .pagination-link:hover {
      border-color: #9db8ce;
      background: var(--blue-soft);
      transform: translateY(-1px);
    }
    .pagination-link span { color: #7b8da0; font-size: 11px; }
    .pagination-link strong {
      overflow: hidden;
      color: var(--navy);
      font-size: 13px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    @media (max-width: 900px) {
      .layout { display: block; }
      aside {
        position: static;
        width: 100%;
        height: auto;
        max-height: 44vh;
        border-right: 0;
        border-bottom: 1px solid var(--line);
      }
      main { width: calc(100% - 24px); margin-top: 12px; }
      .breadcrumbs { margin-top: -8px; }
    }
    @media print {
      aside { display: none; }
      .layout { display: block; }
      main { width: 100%; margin: 0; border: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="layout">
    <aside aria-label="Оглавление">
      <div class="toc-kicker">АИС Расписание</div>
      <div class="toc-title">Содержание документа</div>
      ${sidebar}
    </aside>
    <main>${breadcrumbs}<article>${body}</article>${pagination}</main>
  </div>
</body>
</html>`
}
