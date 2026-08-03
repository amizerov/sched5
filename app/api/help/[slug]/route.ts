import { NextResponse } from 'next/server'

import { loadHelpDocumentMarkdown } from '@/lib/helpDocumentLoader'
import { findHelpDocumentByApiSlug } from '@/lib/helpNavigation'
import { renderMarkdownHelpDocument } from '@/lib/markdownHelp'

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params
  const document = findHelpDocumentByApiSlug(slug)
  if (!document) return new NextResponse('Help document not found', { status: 404 })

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
    console.error(`[help/${slug}] Failed to render Markdown document`, error)
    return new NextResponse('Help document is unavailable', { status: 500 })
  }
}
