import { readFile } from 'fs/promises'
import path from 'path'
import { NextResponse } from 'next/server'

const HELP_FILES: Record<string, string> = {
  'timetable-list': 'timetable-list-help.html',
  'timetable-editor': 'timetable-editor-help.html',
  'plan-flows': 'plan-flows-help.html',
  'series-editor': 'series-editor-help.html'
}

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params
  const fileName = HELP_FILES[slug]
  if (!fileName) return new NextResponse('Help document not found', { status: 404 })

  try {
    const html = await readFile(path.join(process.cwd(), 'docs', fileName), 'utf8')
    return new NextResponse(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'none'; frame-ancestors 'self'"
      }
    })
  } catch (error) {
    console.error(`[help/${slug}] Failed to read help document`, error)
    return new NextResponse('Help document is unavailable', { status: 500 })
  }
}
