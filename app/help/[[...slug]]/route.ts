import { NextResponse } from 'next/server'

import { loadHelpDocumentMarkdown } from '@/lib/helpDocumentLoader'
import { findHelpDocumentByRoute } from '@/lib/helpNavigation'
import { renderMarkdownHelpDocument } from '@/lib/markdownHelp'

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug?: string[] }> }
) {
  const { slug = [] } = await context.params
  const route = slug.join('/')
  const document = findHelpDocumentByRoute(route)

  if (!document) {
    return new NextResponse('Раздел документации не найден', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    })
  }

  try {
    const markdown = await loadHelpDocumentMarkdown(document)
    return new NextResponse(renderMarkdownHelpDocument(markdown, { document }), {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"
      }
    })
  } catch (error) {
    console.error(`[help/${route}] Failed to render Markdown document`, error)
    return new NextResponse('Документ временно недоступен', {
      status: 500,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    })
  }
}
