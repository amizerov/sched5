import { readFile } from 'fs/promises'
import path from 'path'
import { NextResponse } from 'next/server'

import { renderMarkdownHelpDocument } from '@/lib/markdownHelp'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const markdown = await readFile(
      path.join(process.cwd(), 'docs', '1c-asr-gap-analysis-and-roadmap.md'),
      'utf8'
    )

    return new NextResponse(renderMarkdownHelpDocument(markdown), {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
      }
    })
  } catch (error) {
    console.error('[help/roadmap] Failed to render Markdown document', error)
    return new NextResponse('Документ временно недоступен', {
      status: 500,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    })
  }
}
