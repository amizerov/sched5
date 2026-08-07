import 'server-only'

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { getDbPool, sql } from '@/lib/db'
import { normalizeRussianPhone } from './auth-core'

const queryPath = path.join(process.cwd(), 'sql', 'find_max_student_by_phone.sql')
let productionQuery: Promise<string> | null = null

async function getQuery(): Promise<string> {
  const source = process.env.NODE_ENV === 'development'
    ? await readFile(queryPath, 'utf8')
    : await (productionQuery ??= readFile(queryPath, 'utf8'))
  const marker = '-- APP_QUERY_BEGIN'
  const markerIndex = source.indexOf(marker)
  if (markerIndex < 0) throw new Error(`В ${path.basename(queryPath)} отсутствует маркер ${marker}`)
  return source.slice(markerIndex + marker.length).trim()
}

export type StudentPhoneResolution =
  | { status: 'found'; studentId: number; personId: number; displayName: string; normalizedPhone: string }
  | { status: 'invalid' | 'not-found' | 'ambiguous' }

export async function findStudentByPhone(phoneValue: string): Promise<StudentPhoneResolution> {
  const normalizedPhone = normalizeRussianPhone(phoneValue)
  if (!normalizedPhone) return { status: 'invalid' }

  const pool = await getDbPool()
  const result = await pool.request()
    .input('normalized_phone', sql.NVarChar(11), normalizedPhone)
    .query<{ student_id: number; person_id: number; display_name: string | null }>(await getQuery())

  const students = new Map<number, { personId: number; displayName: string }>()
  for (const row of result.recordset ?? []) {
    const studentId = Number(row.student_id)
    const personId = Number(row.person_id)
    if (!Number.isSafeInteger(studentId) || studentId <= 0) continue
    if (!Number.isSafeInteger(personId) || personId <= 0) continue
    students.set(studentId, {
      personId,
      displayName: String(row.display_name || 'Студент').trim()
    })
  }
  if (!students.size) return { status: 'not-found' }
  if (students.size !== 1) return { status: 'ambiguous' }
  const [studentId, student] = students.entries().next().value as [number, { personId: number; displayName: string }]
  return { status: 'found', studentId, personId: student.personId, displayName: student.displayName, normalizedPhone }
}
