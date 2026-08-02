import { readFile } from 'fs/promises'
import path from 'path'
import { NextResponse } from 'next/server'
import { renderMarkdownHelpDocument } from '@/lib/markdownHelp'

const HELP_FILES: Record<string, string> = {
  'timetable-list': 'timetable-list-help.html',
  'timetable-editor': 'timetable-editor-help.html',
  'plan-flows': 'plan-flows-help.html',
  'series-editor': 'series-editor-help.html',
  'schedule-board': 'schedule-board-help.html',
  'groups': 'groups-help.html',
  'audience-editor': 'audience-editor-help.html',
  'teacher-picker': 'teacher-picker-help.html',
  'audfond': 'audfond-help.html'
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params
  if (slug === 'home-roadmap') {
    try {
      const markdown = await readFile(
        path.join(process.cwd(), 'docs', '1c-asr-gap-analysis-and-roadmap.md'),
        'utf8'
      )
      return new NextResponse(renderMarkdownHelpDocument(markdown), {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"
        }
      })
    } catch (error) {
      console.error('[help/home-roadmap] Failed to render Markdown document', error)
      return new NextResponse('Help document is unavailable', { status: 500 })
    }
  }

  const fileName = HELP_FILES[slug]
  if (!fileName) return new NextResponse('Help document not found', { status: 404 })

  try {
    let html = await readFile(path.join(process.cwd(), 'docs', fileName), 'utf8')

    if (slug === 'teacher-picker') {
      const [teacherQuery, similarSubjectsQuery] = await Promise.all([
        readFile(path.join(process.cwd(), 'sql', 'fetch_teachers_for_discipline.sql'), 'utf8'),
        readFile(path.join(process.cwd(), 'sql', 'find_similar_teacher_subjects.sql'), 'utf8')
      ])
      html = html
        .replace('<!-- FETCH_TEACHERS_SQL -->', escapeHtml(teacherQuery))
        .replace('<!-- SIMILAR_SUBJECTS_SQL -->', escapeHtml(similarSubjectsQuery))
    }

    if (slug === 'audience-editor') {
      const previewQuery = await readFile(
        path.join(process.cwd(), 'sql', 'preview_audience_structure.sql'),
        'utf8'
      )
      html = html.replace('<!-- PREVIEW_AUDIENCE_STRUCTURE_SQL -->', escapeHtml(previewQuery))
    }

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
