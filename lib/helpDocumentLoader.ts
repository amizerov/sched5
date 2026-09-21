import 'server-only'

import { readFile } from 'fs/promises'
import path from 'path'

import type { HelpDocumentDefinition } from '@/lib/helpNavigation'

export async function loadHelpDocumentMarkdown(document: HelpDocumentDefinition): Promise<string> {
  let markdown = await readFile(path.join(process.cwd(), 'docs', document.file), 'utf8')

  if (document.apiSlug === 'teacher-picker') {
    const [teacherQuery, similarSubjectsQuery] = await Promise.all([
      readFile(path.join(process.cwd(), 'sql', 'fetch_teachers_for_discipline.sql'), 'utf8'),
      readFile(path.join(process.cwd(), 'sql', 'find_similar_teacher_subjects.sql'), 'utf8')
    ])
    markdown = markdown
      .replace('{{FETCH_TEACHERS_SQL}}', teacherQuery.trim())
      .replace('{{SIMILAR_SUBJECTS_SQL}}', similarSubjectsQuery.trim())
  }

  if (document.apiSlug === 'audience-editor') {
    const previewQuery = await readFile(
      path.join(process.cwd(), 'sql', 'preview_audience_structure.sql'),
      'utf8'
    )
    markdown = markdown.replace('{{PREVIEW_AUDIENCE_STRUCTURE_SQL}}', previewQuery.trim())
  }

  if (document.apiSlug === 'audience-picker') {
    const compatibilityQuery = await readFile(
      path.join(process.cwd(), 'sql', 'fetch_series_audience_compatibility.sql'),
      'utf8'
    )
    markdown = markdown.replace('{{FETCH_SERIES_AUDIENCE_COMPATIBILITY_SQL}}', compatibilityQuery.trim())
  }

  return markdown
}
