'use server'

import { readFile } from 'fs/promises'
import path from 'path'
import { getDbPool, getMsuSchedDbPool, sql } from '@/lib/db'
import { authorize, AuthorizationError } from '@/lib/auth/authorization'
import { teacherDirectoryNameKey, teacherNameMatch, teacherNameWords } from '@/lib/teacher-directory-matching'

let fetchTeachersForDisciplineSqlPromise: Promise<string> | null = null
let findSimilarTeacherSubjectsSqlPromise: Promise<string> | null = null
let fetchTeachingChairsSqlPromise: Promise<string> | null = null
let teacherDirectory: { expiresAt: number; rows: Promise<TeacherDirectoryEntry[][]> } | null = null
const EMBEDDING_SERVICE_URL = (process.env.EMBEDDING_SERVICE_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')

function getApplicationQuery(sqlFile: string, fileName: string): string {
  const queryMarker = '-- APP_QUERY_BEGIN'
  const markerIndex = sqlFile.indexOf(queryMarker)
  if (markerIndex < 0) {
    throw new Error(`В ${fileName} отсутствует маркер ${queryMarker}`)
  }
  return sqlFile.slice(markerIndex + queryMarker.length).trim()
}

function getFetchTeachersForDisciplineSql(): Promise<string> {
  if (!fetchTeachersForDisciplineSqlPromise) {
    fetchTeachersForDisciplineSqlPromise = readFile(
      path.join(process.cwd(), 'sql', 'fetch_teachers_for_discipline.sql'),
      'utf8',
    ).then((sqlFile) => getApplicationQuery(sqlFile, 'fetch_teachers_for_discipline.sql'))
  }

  return fetchTeachersForDisciplineSqlPromise
}

function getFindSimilarTeacherSubjectsSql(): Promise<string> {
  if (!findSimilarTeacherSubjectsSqlPromise) {
    findSimilarTeacherSubjectsSqlPromise = readFile(
      path.join(process.cwd(), 'sql', 'find_similar_teacher_subjects.sql'),
      'utf8',
    ).then((sqlFile) => getApplicationQuery(sqlFile, 'find_similar_teacher_subjects.sql'))
  }

  return findSimilarTeacherSubjectsSqlPromise
}

function getFetchTeachingChairsSql(): Promise<string> {
  if (!fetchTeachingChairsSqlPromise) {
    fetchTeachingChairsSqlPromise = readFile(
      path.join(process.cwd(), 'sql', 'fetch_teaching_chairs.sql'),
      'utf8',
    ).then((sqlFile) => getApplicationQuery(sqlFile, 'fetch_teaching_chairs.sql'))
  }

  return fetchTeachingChairsSqlPromise
}

export interface Teacher {
  Section_Code?: number
  teacher_id: number
  Last_Name: string
  First_Name: string
  Second_Name: string
  First_Year?: number | null
  Last_Year?: number | null
  Last_Plan_Year?: number | null
  Last_Fact_Year?: number | null
  First_Academic_Year?: string | null
  Last_Academic_Year?: string | null
  Count_Years: number
  Post_Name?: string | null
  Chair_Name?: string | null
  current_dept_num?: string | null
  Dept_Source?: string | null
  Current_Faculty_Id?: number | null
  Current_Faculty_Name?: string | null
  Last_Subject_Faculty_Year?: number | null
  Last_Subject_Faculty_Id?: number | null
  Last_Subject_Faculty_Name?: string | null
  Load_Source_Code?: string | null
  Activity_Match_Code?: string | null
  Source_Year?: number | null
  Subject_Id?: number | null
  Subject_Owner_NFirm?: number | null
  Id_Confirmed?: boolean | number | null
}

export interface TeacherDisplay {
  id: number
  fullName: string
  initials: string
  years: number
  firstYear: number | null
  lastYear: number | null
  lastPlanYear: number | null
  lastFactYear: number | null
  firstAcademicYear: string | null
  lastAcademicYear: string | null
  postName: string | null
  chairName: string | null
  currentDeptNum: string | null
  deptSource: 'requested' | 'fallback' | null
  currentFacultyId: number | null
  currentFacultyName: string | null
  lastSubjectFacultyYear: number | null
  lastSubjectFacultyId: number | null
  lastSubjectFacultyName: string | null
  loadSource: TeacherLoadSource
  activityMatch: TeacherActivityMatch
  sourceYear: number | null
  subjectId: number | null
  subjectOwnerNfirm: number | null
  idConfirmed: boolean
}

export type TeacherActivityMatch = 'exact' | 'compatible' | 'subject_any'
export type TeacherLoadSource = 'plan' | 'fact'

export interface TeacherDirectoryEntry {
  id: number
  fullName: string
  departmentId: number | null
  departmentName: string | null
  linkedTeacher?: { id: number; fullName: string }
}

interface TeacherDirectoryRow {
  id: number
  full_name: string
  department_id: number | null
  department_name: string | null
}

export async function searchTeacherDirectory(query: string, timetableId?: number): Promise<{
  schedule: TeacherDirectoryEntry[]
  workload: TeacherDirectoryEntry[]
  canLink: boolean
}> {
  const words = teacherNameWords(query.slice(0, 150))
  if (!words.some((word) => word.length >= 2)) return { schedule: [], workload: [], canLink: false }

  if (!teacherDirectory || teacherDirectory.expiresAt <= Date.now()) {
    const rows = Promise.all([
      getDbPool(),
      readFile(path.join(process.cwd(), 'sql', 'fetch_teacher_directory.sql'), 'utf8'),
    ]).then(async ([pool, queryText]) => {
      const result = await pool.request().query<TeacherDirectoryRow>(queryText)
      return Object.values(result.recordsets).map((table) => table.map((row) => ({
        id: row.id,
        fullName: row.full_name,
        departmentId: row.department_id,
        departmentName: row.department_name,
      })))
    }).catch((error: unknown) => {
      if (teacherDirectory?.rows === rows) teacherDirectory = null
      throw error
    })
    teacherDirectory = { expiresAt: Date.now() + 60_000, rows }
  }

  const [schedule = [], workload = []] = await teacherDirectory.rows
  const findMatches = (entries: TeacherDirectoryEntry[]) => entries
    .flatMap((entry) => {
      const score = teacherNameMatch(words, teacherNameWords(entry.fullName))
      return score === null ? [] : [{ entry, score }]
    })
    .sort((a, b) => a.score - b.score || a.entry.fullName.localeCompare(b.entry.fullName, 'ru') || a.entry.id - b.entry.id)
    .slice(0, 10)
    .map(({ entry }) => entry)

  const matches = { schedule: findMatches(schedule), workload: findMatches(workload), canLink: false }
  if (!matches.workload.length || !Number.isSafeInteger(timetableId) || !timetableId || timetableId <= 0 || timetableId > 2147483647) {
    return matches
  }
  try {
    await authorize({ permission: 'schedule.edit', resource: { type: 'timetable', id: timetableId } })
  } catch (error) {
    if (error instanceof AuthorizationError) return matches
    throw error
  }

  const pool = await getMsuSchedDbPool()
  const links = await pool.request()
    .input('timetable_id', sql.Int, timetableId)
    .query<{
      workload_teacher_id: number | null
      workload_department_id: number | null
      prepod_id: number | null
      full_name: string | null
    }>(`
      IF OBJECT_ID(N'dbo.TeacherWorkloadLink', N'U') IS NOT NULL
        SELECT link.workload_teacher_id, link.workload_department_id, link.prepod_id,
          LTRIM(RTRIM(prepod.[Name])) AS full_name
        FROM dbo.Timetable AS timetable
        INNER JOIN dbo.Facultet AS faculty ON faculty.id = timetable.facultet_id
        LEFT JOIN dbo.TeacherWorkloadLink AS link ON link.faculty_nfirm = faculty.NFirm
        LEFT JOIN dbo.Prepod AS prepod ON prepod.id = link.prepod_id
        WHERE timetable.id = @timetable_id AND faculty.NFirm > 0 AND timetable.status <> N'archived';
    `)
  const linkRows = links.recordset ?? []
  const bySource = new Map(linkRows.flatMap((link) =>
    link.prepod_id != null && link.full_name ? [[
      `${link.workload_teacher_id}:${link.workload_department_id}`,
      { id: link.prepod_id, fullName: link.full_name },
    ] as const] : []
  ))
  return {
    ...matches,
    canLink: linkRows.length > 0,
    workload: matches.workload.map((teacher) => ({
      ...teacher,
      linkedTeacher: bySource.get(`${teacher.id}:${teacher.departmentId}`),
    })),
  }
}

export async function linkWorkloadTeacher(input: {
  timetableId: number
  facultyNfirm: number
  prepodId: number
  workloadTeacherId: number
  workloadDepartmentId: number
}): Promise<{ success: true } | { success: false; message: string }> {
  const { timetableId, facultyNfirm, prepodId, workloadTeacherId, workloadDepartmentId } = input
  if ([timetableId, facultyNfirm, prepodId, workloadTeacherId, workloadDepartmentId].some(
    (id) => !Number.isSafeInteger(id) || id <= 0 || id > 2147483647
  )) {
    return { success: false, message: 'Выберите преподавателя расписания и запись базы нагрузки.' }
  }

  try {
    const actor = await authorize({ permission: 'schedule.edit', resource: { type: 'timetable', id: timetableId } })
    const pool = await getMsuSchedDbPool()
    const result = await pool.request()
      .input('timetable_id', sql.Int, timetableId)
      .input('faculty_nfirm', sql.Int, facultyNfirm)
      .input('prepod_id', sql.Int, prepodId)
      .input('workload_teacher_id', sql.Int, workloadTeacherId)
      .input('workload_department_id', sql.Int, workloadDepartmentId)
      .query<{ local_name: string; workload_name: string }>(`
        SELECT prepod.[Name] AS local_name, CONCAT(
          RTRIM(teacher.Last_Name), N' ', RTRIM(teacher.First_Name), N' ', RTRIM(teacher.Second_Name)
        ) AS workload_name
        FROM dbo.Timetable AS timetable
        INNER JOIN dbo.Facultet AS faculty ON faculty.id = timetable.facultet_id
        INNER JOIN dbo.Prepod AS prepod ON prepod.id = @prepod_id
        INNER JOIN nagruzka.dbo.Teacher AS teacher
          ON teacher.Prk_Teacher = @workload_teacher_id AND teacher.Dept_Num = @workload_department_id
        WHERE timetable.id = @timetable_id AND faculty.NFirm = @faculty_nfirm;
      `)
    const candidate = result.recordset[0]
    if (!candidate || !teacherDirectoryNameKey(candidate.workload_name) ||
      teacherDirectoryNameKey(candidate.local_name) !== teacherDirectoryNameKey(candidate.workload_name)) {
      return { success: false, message: 'Не удалось подтвердить совпадение ФИО в выбранных записях. Обновите поиск.' }
    }

    await pool.request()
      .input('timetable_id', sql.Int, timetableId)
      .input('faculty_nfirm', sql.Int, facultyNfirm)
      .input('prepod_id', sql.Int, prepodId)
      .input('workload_teacher_id', sql.Int, workloadTeacherId)
      .input('workload_department_id', sql.Int, workloadDepartmentId)
      .input('linked_by', sql.BigInt, actor.appUserId)
      .input('local_name', sql.NVarChar(150), candidate.local_name)
      .input('workload_name', sql.NVarChar(4000), candidate.workload_name)
      .query(await readFile(path.join(process.cwd(), 'sql', 'link_workload_teacher.sql'), 'utf8'))
    return { success: true }
  } catch (error) {
    if (error instanceof AuthorizationError || [51020, 51021].includes(getDatabaseErrorNumber(error) ?? 0)) {
      return { success: false, message: getDatabaseErrorMessage(error) }
    }
    if (getDatabaseErrorNumber(error) === 208) {
      return { success: false, message: 'Хранилище связей с базой нагрузки ещё не установлено.' }
    }
    console.error('Ошибка привязки преподавателя к базе нагрузки:', error)
    return { success: false, message: 'Не удалось сохранить связь. Повторите попытку.' }
  }
}

export interface TeacherSearchResolution {
  subjectMatchMethod: string | null
  loadSource: TeacherLoadSource | null
  activityMatch: TeacherActivityMatch | null
  sourceYear: number | null
  historyActivityMatch: TeacherActivityMatch | null
  otherFacultyActivityMatch: TeacherActivityMatch | null
  historyOtherFacultyActivityMatch: TeacherActivityMatch | null
}

export interface TeacherSubjectSuggestion {
  subjectId: number
  subjectNfirm: number
  subjectName: string
  matchType: 'EXACT_NAME' | 'ALL_EXACT_TOKENS' | 'PARTIAL_EXACT_TOKENS' | 'WORD_PREFIX' | 'BGE_M3'
  source: 'sql' | 'semantic'
  similarityPercent: number
  semanticScore: number | null
  exactTokenCount: number
  prefixTokenCount: number
  teacherCount: number
  lastYear: number | null
}

export interface TeacherSearchResult {
  teachers: TeacherDisplay[]
  otherFacultyTeachers: TeacherDisplay[]
  historicalTeachers: TeacherDisplay[]
  historicalOtherFacultyTeachers: TeacherDisplay[]
  resolution: TeacherSearchResolution | null
  resolvedSubjects: NagruzkaSubjectRef[]
  suggestions: TeacherSubjectSuggestion[]
  error: string | null
}

interface TeacherResolutionRow {
  Subject_Match_Method?: string | null
  Load_Source_Code?: string | null
  Activity_Match_Code?: string | null
  Source_Year?: number | null
  History_Activity_Match_Code?: string | null
  Other_Faculty_Activity_Match_Code?: string | null
  History_Other_Faculty_Activity_Match_Code?: string | null
}

interface TeacherSubjectSuggestionRow {
  subject_id: number
  subject_nfirm: number
  subject_name: string
  match_type: TeacherSubjectSuggestion['matchType']
  similarity_percent: number
  exact_token_count: number
  prefix_token_count: number
  teacher_count: number
  last_year: number | null
}

interface SemanticSearchSubjectRef {
  subject_id: number
  nfirm: number | null
}

interface SemanticSearchItem {
  name: string
  semantic_score: number | null
  subjects: SemanticSearchSubjectRef[]
}

interface SemanticSearchPayload {
  results?: SemanticSearchItem[]
}

export type NagruzkaSubjectRef = {
  subjectId: number
  subjectNfirm: number
}

export interface TeachingChairsResult {
  source: 'plan' | 'history' | null
  chairNames: string[]
  facultyNames: string[]
}

interface NagruzkaSubjectRow {
  Subject_Id?: number | null
  Subject_Owner_NFirm?: number | null
}

interface TeachingChairRow {
  Chair_Name?: string | null
  Faculty_Id?: number | null
  Faculty_Name?: string | null
  Source_Code?: string | null
  Teaching_Count?: number | null
}

function asActivityMatch(value: unknown): TeacherActivityMatch {
  if (value === 'compatible' || value === 'subject_any') return value
  return 'exact'
}

function asNullableActivityMatch(value: unknown): TeacherActivityMatch | null {
  if (value == null || value === '') return null
  return asActivityMatch(value)
}

function asLoadSource(value: unknown): TeacherLoadSource | null {
  if (value === 'plan' || value === 'fact') return value
  return null
}

function getDatabaseErrorNumber(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null
  const value = 'number' in error ? Number(error.number) : Number.NaN
  return Number.isInteger(value) ? value : null
}

function getDatabaseErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim()
  return 'Неизвестная ошибка базы данных'
}

function getTeacherSearchErrorMessage(errorNumber: number | null, error: unknown): string {
  if (errorNumber === 50005) {
    return 'Дисциплина с переданным ID не найдена в NewStud.'
  }
  if (errorNumber === 50006) {
    return 'ID дисциплины неоднозначен: для точного поиска требуется NFirm дисциплины.'
  }
  if (errorNumber === 50007) {
    return 'Точное соответствие дисциплины в исторической базе нагрузки не найдено.'
  }
  if (errorNumber === 50008) {
    return 'Название дисциплины соответствует нескольким предметам в исторической базе.'
  }
  if (errorNumber === 50010) {
    return 'ID дисциплины связан с несколькими предметами в исторической базе. Требуется проверить Subject_New.'
  }
  return `Ошибка загрузки преподавателей: ${getDatabaseErrorMessage(error)}`
}

function isSubjectResolutionError(errorNumber: number | null): boolean {
  return errorNumber === 50005 || errorNumber === 50007 || errorNumber === 50008
}

async function findSimilarTeacherSubjects(
  facultyId: number,
  subjectName: string,
): Promise<TeacherSubjectSuggestion[]> {
  const pool = await getDbPool()
  const query = await getFindSimilarTeacherSubjectsSql()
  const result = await pool
    .request()
    .input('subject_name', sql.NVarChar(200), subjectName)
    .input('faculty_nfirm', sql.Int, facultyId)
    .input('suggestion_limit', sql.Int, 8)
    .query(query)

  return (result.recordset as TeacherSubjectSuggestionRow[]).map((row) => ({
    subjectId: Number(row.subject_id),
    subjectNfirm: Number(row.subject_nfirm),
    subjectName: String(row.subject_name ?? '').trim(),
    matchType: row.match_type,
    source: 'sql',
    similarityPercent: Number(row.similarity_percent) || 0,
    semanticScore: null,
    exactTokenCount: Number(row.exact_token_count) || 0,
    prefixTokenCount: Number(row.prefix_token_count) || 0,
    teacherCount: Number(row.teacher_count) || 0,
    lastYear: Number(row.last_year) > 0 ? Number(row.last_year) : null,
  }))
}

async function findSemanticTeacherSubjects(subjectName: string): Promise<TeacherSubjectSuggestion[]> {
  const response = await fetch(`${EMBEDDING_SERVICE_URL}/search-subjects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: subjectName,
      top_k: 8,
      force_semantic: true,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(30000),
  })

  if (!response.ok) {
    throw new Error(`embedding-service вернул HTTP ${response.status}`)
  }

  const payload = (await response.json()) as SemanticSearchPayload
  const suggestions: TeacherSubjectSuggestion[] = []
  const seen = new Set<string>()

  for (const item of payload.results ?? []) {
    const score = typeof item.semantic_score === 'number' ? item.semantic_score : null
    for (const subject of item.subjects ?? []) {
      const subjectId = Number(subject.subject_id)
      const subjectNfirm = Number(subject.nfirm)
      if (!Number.isFinite(subjectId) || subjectId <= 0) continue
      if (!Number.isFinite(subjectNfirm) || subjectNfirm <= 0) continue

      const key = `${subjectId}:${subjectNfirm}`
      if (seen.has(key)) continue
      seen.add(key)

      suggestions.push({
        subjectId,
        subjectNfirm,
        subjectName: String(item.name ?? '').trim(),
        matchType: 'BGE_M3',
        source: 'semantic',
        similarityPercent: score == null ? 0 : Math.round(score * 100),
        semanticScore: score,
        exactTokenCount: 0,
        prefixTokenCount: 0,
        teacherCount: 0,
        lastYear: null,
      })

      if (suggestions.length >= 8) return suggestions
    }
  }

  return suggestions
}

async function trySemanticTeacherFallback(
  facultyId: number,
  subjectName: string,
  subjectId: number | null | undefined,
  classTypeId: number | null | undefined,
  academicYearStart: number | null | undefined,
  resolveSubjectOnly = false,
): Promise<TeacherSearchResult | null> {
  const suggestions = await findSemanticTeacherSubjects(subjectName)

  for (const suggestion of suggestions) {
    const result = await fetchTeachersForDiscipline(
      facultyId,
      suggestion.subjectName || subjectName,
      subjectId,
      classTypeId,
      academicYearStart,
      false,
      {
        subjectId: suggestion.subjectId,
        subjectNfirm: suggestion.subjectNfirm,
      },
      resolveSubjectOnly,
    )

    if (
      !result.error
      && (resolveSubjectOnly ? result.resolvedSubjects.length > 0 : result.teachers.length > 0)
    ) {
      return {
        ...result,
        suggestions: [],
      }
    }
  }

  return null
}

export async function getTeachers1(
  facultyId: number,
  subjectName: string,
  subjectId?: number | null,
  classTypeId?: number | null,
  academicYearStart?: number | null,
  nagruzkaSubject?: NagruzkaSubjectRef | null,
): Promise<TeacherSearchResult> {
  return fetchTeachersForDiscipline(
    facultyId,
    subjectName,
    subjectId,
    classTypeId,
    academicYearStart,
    false,
    nagruzkaSubject,
  )
}

export async function getHistoricalTeachers(
  facultyId: number,
  subjectName: string,
  subjectId?: number | null,
  classTypeId?: number | null,
  academicYearStart?: number | null,
  nagruzkaSubject?: NagruzkaSubjectRef | null,
): Promise<TeacherSearchResult> {
  return fetchTeachersForDiscipline(
    facultyId,
    subjectName,
    subjectId,
    classTypeId,
    academicYearStart,
    true,
    nagruzkaSubject,
  )
}

async function fetchTeachersForDiscipline(
  facultyId: number,
  subjectName: string,
  subjectId?: number | null,
  classTypeId?: number | null,
  academicYearStart?: number | null,
  includeHistory = false,
  nagruzkaSubject?: NagruzkaSubjectRef | null,
  resolveSubjectOnly = false,
): Promise<TeacherSearchResult> {
  try {
    const pool = await getDbPool()
    const query = await getFetchTeachersForDisciplineSql()
    const normalizedSubjectId = Number(subjectId)
    const rawClassTypeId = Number(classTypeId)
    const nagruzkaSubjectId = Number(nagruzkaSubject?.subjectId)
    const nagruzkaSubjectNfirm = Number(nagruzkaSubject?.subjectNfirm)
    // В старых Series встречался отдельный ID 6 для экзамена; актуальный
    // справочник msu_sched объединяет зачёт и экзамен под ID 5.
    const normalizedClassTypeId = rawClassTypeId === 6 ? 5 : rawClassTypeId
    const normalizedAcademicYearStart = Number(academicYearStart)
    const result = await pool
      .request()
      .input('faculty_nfirm', sql.Int, facultyId)
      .input('subject_name', sql.NVarChar(200), subjectName)
      .input(
        'newstud_subject_id',
        sql.Int,
        Number.isInteger(normalizedSubjectId) && normalizedSubjectId > 0
          ? normalizedSubjectId
          : null,
      )
      .input('newstud_subject_nfirm', sql.Int, null)
      .input(
        'nagruzka_subject_id',
        sql.Int,
        Number.isInteger(nagruzkaSubjectId) && nagruzkaSubjectId > 0
          ? nagruzkaSubjectId
          : null,
      )
      .input(
        'nagruzka_subject_nfirm',
        sql.Int,
        Number.isInteger(nagruzkaSubjectNfirm) && nagruzkaSubjectNfirm > 0
          ? nagruzkaSubjectNfirm
          : null,
      )
      .input(
        'class_type_id',
        sql.Int,
        Number.isInteger(normalizedClassTypeId)
        && normalizedClassTypeId >= 1
        && normalizedClassTypeId <= 5
          ? normalizedClassTypeId
          : null,
      )
      .input('include_history', sql.Bit, includeHistory)
      .input('resolve_subject_only', sql.Bit, resolveSubjectOnly)
      .input(
        'academic_year_start',
        sql.Int,
        Number.isInteger(normalizedAcademicYearStart) && normalizedAcademicYearStart >= 1900
          ? normalizedAcademicYearStart
          : new Date().getFullYear(),
      )
      .query(query)

    const recordsets = Object.values(result.recordsets)
    if (resolveSubjectOnly) {
      const resolvedSubjects = ((recordsets[0] ?? []) as NagruzkaSubjectRow[])
        .map((row) => ({
          subjectId: Number(row.Subject_Id),
          subjectNfirm: Number(row.Subject_Owner_NFirm),
        }))
        .filter((subject) => (
          Number.isInteger(subject.subjectId)
          && subject.subjectId > 0
          && Number.isInteger(subject.subjectNfirm)
          && subject.subjectNfirm > 0
        ))

      return {
        teachers: [],
        otherFacultyTeachers: [],
        historicalTeachers: [],
        historicalOtherFacultyTeachers: [],
        resolution: null,
        resolvedSubjects,
        suggestions: [],
        error: null,
      }
    }

    const mapTeachers = (rows: Teacher[]): TeacherDisplay[] => rows.map((teacher: Teacher) => {
      const lastName = teacher.Last_Name?.trim() ?? ''
      const firstName = teacher.First_Name?.trim() ?? ''
      const secondName = teacher.Second_Name?.trim() ?? ''
      const fullName = [lastName, firstName, secondName].filter(Boolean).join(' ')
      const initials = `${lastName} ${firstName.charAt(0)}.${secondName.charAt(0)}.`

      const firstYear = Number(teacher.First_Year)
      const lastYear = Number(teacher.Last_Year)
      const lastSubjectFacultyYear = Number(teacher.Last_Subject_Faculty_Year)
      const currentFacultyId = Number(teacher.Current_Faculty_Id)
      const lastSubjectFacultyId = Number(teacher.Last_Subject_Faculty_Id)

      const rawSource = teacher.Dept_Source?.trim().toLowerCase()
      const deptSource: TeacherDisplay['deptSource'] =
        rawSource === 'requested' ? 'requested' : rawSource === 'fallback' ? 'fallback' : null

      return {
        id: teacher.teacher_id,
        fullName,
        initials,
        years: teacher.Count_Years,
        firstYear: Number.isFinite(firstYear) && firstYear > 0 ? firstYear : null,
        lastYear: Number.isFinite(lastYear) && lastYear > 0 ? lastYear : null,
        lastPlanYear: Number(teacher.Last_Plan_Year) || null,
        lastFactYear: Number(teacher.Last_Fact_Year) || null,
        firstAcademicYear:
          typeof teacher.First_Academic_Year === 'string' && teacher.First_Academic_Year.trim()
            ? teacher.First_Academic_Year.trim()
            : null,
        lastAcademicYear:
          typeof teacher.Last_Academic_Year === 'string' && teacher.Last_Academic_Year.trim()
            ? teacher.Last_Academic_Year.trim()
            : null,
        postName: typeof teacher.Post_Name === 'string' && teacher.Post_Name.trim()
          ? teacher.Post_Name.trim()
          : null,
        chairName: typeof teacher.Chair_Name === 'string' && teacher.Chair_Name.trim()
          ? teacher.Chair_Name.trim()
          : null,
        currentDeptNum: teacher.current_dept_num != null ? String(teacher.current_dept_num) : null,
        deptSource,
        currentFacultyId: Number.isFinite(currentFacultyId) && currentFacultyId > 0
          ? currentFacultyId
          : null,
        currentFacultyName:
          typeof teacher.Current_Faculty_Name === 'string' && teacher.Current_Faculty_Name.trim()
            ? teacher.Current_Faculty_Name.trim()
            : null,
        lastSubjectFacultyYear:
          Number.isFinite(lastSubjectFacultyYear) && lastSubjectFacultyYear > 0
            ? lastSubjectFacultyYear
            : null,
        lastSubjectFacultyId:
          Number.isFinite(lastSubjectFacultyId) && lastSubjectFacultyId > 0
            ? lastSubjectFacultyId
            : null,
        lastSubjectFacultyName:
          typeof teacher.Last_Subject_Faculty_Name === 'string'
          && teacher.Last_Subject_Faculty_Name.trim()
            ? teacher.Last_Subject_Faculty_Name.trim()
            : null,
        loadSource: teacher.Load_Source_Code === 'plan' ? 'plan' : 'fact',
        activityMatch: asActivityMatch(teacher.Activity_Match_Code),
        sourceYear: Number(teacher.Source_Year) > 0 ? Number(teacher.Source_Year) : null,
        subjectId: Number(teacher.Subject_Id) > 0 ? Number(teacher.Subject_Id) : null,
        subjectOwnerNfirm:
          Number(teacher.Subject_Owner_NFirm) > 0 ? Number(teacher.Subject_Owner_NFirm) : null,
        idConfirmed: Boolean(teacher.Id_Confirmed),
      }
    })

    const teacherRows = (recordsets[0] ?? []) as Teacher[]
    const teachers = mapTeachers(teacherRows.filter((row) => Number(row.Section_Code) === 1))
    const otherFacultyTeachers = mapTeachers(teacherRows.filter((row) => Number(row.Section_Code) === 2))
    const historicalTeachers = mapTeachers(teacherRows.filter((row) => Number(row.Section_Code) === 3))
    const historicalOtherFacultyTeachers = mapTeachers(teacherRows.filter((row) => Number(row.Section_Code) === 4))

    const resolutionRow = (recordsets[1]?.[0] ?? null) as TeacherResolutionRow | null
    const fallbackResolutionRow = (recordsets[0]?.[0] ?? null) as TeacherResolutionRow | null
    const rawResolution = resolutionRow ?? fallbackResolutionRow
    const resolution: TeacherSearchResolution = {
      subjectMatchMethod:
        typeof rawResolution?.Subject_Match_Method === 'string'
          ? rawResolution.Subject_Match_Method
          : null,
      loadSource: asLoadSource(rawResolution?.Load_Source_Code),
      activityMatch: asNullableActivityMatch(rawResolution?.Activity_Match_Code),
      sourceYear: Number(rawResolution?.Source_Year) > 0 ? Number(rawResolution?.Source_Year) : null,
      historyActivityMatch: asNullableActivityMatch(rawResolution?.History_Activity_Match_Code),
      otherFacultyActivityMatch: asNullableActivityMatch(rawResolution?.Other_Faculty_Activity_Match_Code),
      historyOtherFacultyActivityMatch: asNullableActivityMatch(rawResolution?.History_Other_Faculty_Activity_Match_Code),
    }
    const resolvedSubjects = ((recordsets[2] ?? []) as NagruzkaSubjectRow[])
      .map((row) => ({
        subjectId: Number(row.Subject_Id),
        subjectNfirm: Number(row.Subject_Owner_NFirm),
      }))
      .filter((subject) => (
        Number.isInteger(subject.subjectId)
        && subject.subjectId > 0
        && Number.isInteger(subject.subjectNfirm)
        && subject.subjectNfirm > 0
      ))

    return {
      teachers: teachers.sort((a, b) => a.initials.localeCompare(b.initials, 'ru')),
      otherFacultyTeachers: otherFacultyTeachers.sort((a, b) => a.initials.localeCompare(b.initials, 'ru')),
      historicalTeachers: historicalTeachers.sort((a, b) => {
        const yearDifference = (b.lastYear ?? 0) - (a.lastYear ?? 0)
        return yearDifference || a.initials.localeCompare(b.initials, 'ru')
      }),
      historicalOtherFacultyTeachers: historicalOtherFacultyTeachers.sort((a, b) => {
        const yearDifference = (b.lastYear ?? 0) - (a.lastYear ?? 0)
        return yearDifference || a.initials.localeCompare(b.initials, 'ru')
      }),
      resolution,
      resolvedSubjects,
      suggestions: [],
      error: null,
    }
  } catch (error) {
    console.error('Ошибка получения списка преподавателей:', error)
    const errorNumber = getDatabaseErrorNumber(error)
    let suggestions: TeacherSubjectSuggestion[] = []

    if (isSubjectResolutionError(errorNumber) && !nagruzkaSubject) {
      try {
        const semanticResult = await trySemanticTeacherFallback(
          facultyId,
          subjectName,
          subjectId,
          classTypeId,
          academicYearStart,
          resolveSubjectOnly,
        )
        if (semanticResult) return semanticResult
      } catch (semanticError) {
        console.error('Ошибка семантического поиска похожих дисциплин:', semanticError)
      }

      try {
        suggestions = await findSimilarTeacherSubjects(facultyId, subjectName)
      } catch (suggestionError) {
        console.error('Ошибка диагностического поиска похожих дисциплин:', suggestionError)
      }
    }

    return {
      teachers: [],
      otherFacultyTeachers: [],
      historicalTeachers: [],
      historicalOtherFacultyTeachers: [],
      resolution: null,
      resolvedSubjects: [],
      suggestions,
      error: getTeacherSearchErrorMessage(errorNumber, error),
    }
  }
}

export async function getTeachingChairs(
  facultyId: number,
  subjectName: string,
  subjectId?: number | null,
  academicYearStart?: number | null,
): Promise<TeachingChairsResult> {
  const normalizedFacultyId = Number(facultyId)
  const normalizedAcademicYearStart = Number(academicYearStart)
  const normalizedSubjectName = String(subjectName ?? '').trim()

  if (
    !Number.isInteger(normalizedFacultyId)
    || normalizedFacultyId <= 0
    || !Number.isInteger(normalizedAcademicYearStart)
    || normalizedAcademicYearStart < 1900
    || !normalizedSubjectName
  ) {
    return { source: null, chairNames: [], facultyNames: [] }
  }

  const subjectResolution = await fetchTeachersForDiscipline(
    normalizedFacultyId,
    normalizedSubjectName,
    subjectId,
    null,
    normalizedAcademicYearStart,
    false,
    null,
    true,
  )

  if (subjectResolution.error || subjectResolution.resolvedSubjects.length === 0) {
    return { source: null, chairNames: [], facultyNames: [] }
  }

  const subjectDocument = `<subjects>${subjectResolution.resolvedSubjects
    .map((subject) => `<subject id="${subject.subjectId}" nfirm="${subject.subjectNfirm}" />`)
    .join('')}</subjects>`
  const pool = await getDbPool()
  const query = await getFetchTeachingChairsSql()
  const result = await pool
    .request()
    .input('faculty_nfirm', sql.Int, normalizedFacultyId)
    .input('academic_year_start', sql.Int, normalizedAcademicYearStart)
    .input('subject_ids_xml', sql.NVarChar(sql.MAX), subjectDocument)
    .query(query)

  const rows = (result.recordset ?? []) as TeachingChairRow[]
  const chairCounts = new Map<string, number>()
  for (const row of rows) {
    const chairName = String(row.Chair_Name ?? '').trim()
    if (!chairName) continue
    const teachingCount = Number(row.Teaching_Count)
    chairCounts.set(
      chairName,
      (chairCounts.get(chairName) ?? 0)
        + (Number.isFinite(teachingCount) && teachingCount > 0 ? teachingCount : 0),
    )
  }
  const chairNames = Array.from(chairCounts)
    .sort(([leftName, leftCount], [rightName, rightCount]) => (
      rightCount - leftCount || leftName.localeCompare(rightName, 'ru')
    ))
    .map(([chairName]) => chairName)
  const facultyNames = Array.from(new Set(
    rows
      .filter((row) => {
        const rowFacultyId = Number(row.Faculty_Id)
        return !Number.isInteger(rowFacultyId) || rowFacultyId !== normalizedFacultyId
      })
      .map((row) => String(row.Faculty_Name ?? '').trim())
      .filter(Boolean),
  )).sort((left, right) => left.localeCompare(right, 'ru'))
  const source = rows.some((row) => row.Source_Code === 'plan')
    ? 'plan'
    : rows.some((row) => row.Source_Code === 'history')
      ? 'history'
      : null

  return { source, chairNames, facultyNames }
}
