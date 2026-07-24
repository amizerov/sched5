import { readFile } from 'fs/promises'
import path from 'path'
import { NextResponse } from 'next/server'

const ASSETS: Record<string, { name: string; type: string }> = {
  'help-page-layout.css': { name: 'help-page-layout.css', type: 'text/css; charset=utf-8' },
  'help-sql.css': { name: 'help-sql.css', type: 'text/css; charset=utf-8' },
  'help-sql.js': { name: 'help-sql.js', type: 'text/javascript; charset=utf-8' }
}

export async function GET(_request: Request, context: { params: Promise<{ file: string }> }) {
  const { file } = await context.params
  const asset = ASSETS[file]
  if (!asset) return new NextResponse('Not found', { status: 404 })

  try {
    const content = await readFile(path.join(process.cwd(), 'docs', asset.name), 'utf8')
    return new NextResponse(content, {
      headers: {
        'Content-Type': asset.type,
        'Cache-Control': 'no-store'
      }
    })
  } catch {
    return new NextResponse('Unavailable', { status: 500 })
  }
}
