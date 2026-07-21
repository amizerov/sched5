'use server'

import { readFile } from 'fs/promises'
import path from 'path'
import { getDbPool, sql } from '@/lib/db'

type TeacherScope = 1 | 2 | 3

let fetchTeachersForDisciplineSqlPromise: Promise<string> | null = null

function getFetchTeachersForDisciplineSql(): Promise<string> {
  if (!fetchTeachersForDisciplineSqlPromise) {
    fetchTeachersForDisciplineSqlPromise = readFile(
      path.join(process.cwd(), 'sql', 'fetch_teachers_for_discipline.sql'),
      'utf8',
    )
  }

  return fetchTeachersForDisciplineSqlPromise
}

export interface Teacher {
  prepod_id: number
  Last_Name: string
  First_Name: string
  Second_Name: string
  First_Year?: number | null
  Last_Year?: number | null
  First_Academic_Year?: string | null
  Last_Academic_Year?: string | null
  Count_Years: number
  Post_Name?: string | null
  current_dept_num?: string | null
  Dept_Source?: string | null
  Current_Faculty_Id?: number | null
  Current_Faculty_Name?: string | null
  Last_Subject_Faculty_Year?: number | null
  Last_Subject_Faculty_Id?: number | null
  Last_Subject_Faculty_Name?: string | null
}

export interface TeacherDisplay {
  id: number
  fullName: string
  initials: string
  years: number
  firstYear: number | null
  lastYear: number | null
  firstAcademicYear: string | null
  lastAcademicYear: string | null
  postName: string | null
  currentDeptNum: string | null
  deptSource: 'requested' | 'fallback' | null
  currentFacultyId: number | null
  currentFacultyName: string | null
  lastSubjectFacultyYear: number | null
  lastSubjectFacultyId: number | null
  lastSubjectFacultyName: string | null
}

export async function getTeachers1(
  facultyId: number,
  subjectName: string,
  subjectId?: number | null,
  classTypeId?: number | null,
): Promise<TeacherDisplay[]> {
  return fetchTeachersForDiscipline(1, facultyId, subjectName, subjectId, classTypeId)
}

export async function getTeachers2(
  facultyId: number,
  subjectName: string,
  subjectId?: number | null,
  classTypeId?: number | null,
): Promise<TeacherDisplay[]> {
  return fetchTeachersForDiscipline(2, facultyId, subjectName, subjectId, classTypeId)
}

export async function getTeachers3(
  facultyId: number,
  subjectName: string,
  subjectId?: number | null,
  classTypeId?: number | null,
): Promise<TeacherDisplay[]> {
  return fetchTeachersForDiscipline(3, facultyId, subjectName, subjectId, classTypeId)
}

async function fetchTeachersForDiscipline(
  scope: TeacherScope,
  facultyId: number,
  subjectName: string,
  subjectId?: number | null,
  classTypeId?: number | null,
): Promise<TeacherDisplay[]> {
  try {
    const pool = await getDbPool()
    const query = await getFetchTeachersForDisciplineSql()
    const normalizedSubjectId = Number(subjectId)
    const rawClassTypeId = Number(classTypeId)
    // В старых Series встречался отдельный ID 6 для экзамена; актуальный
    // справочник msu_sched объединяет зачёт и экзамен под ID 5.
    const normalizedClassTypeId = rawClassTypeId === 6 ? 5 : rawClassTypeId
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
        'class_type_id',
        sql.Int,
        Number.isInteger(normalizedClassTypeId)
        && normalizedClassTypeId >= 1
        && normalizedClassTypeId <= 5
          ? normalizedClassTypeId
          : null,
      )
      .input('years_back', sql.Int, 10)
      .input('teacher_scope', sql.TinyInt, scope)
      .query(query)

    const teachers: TeacherDisplay[] = result.recordset.map((teacher: Teacher) => {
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
        id: teacher.prepod_id,
        fullName,
        initials,
        years: teacher.Count_Years,
        firstYear: Number.isFinite(firstYear) && firstYear > 0 ? firstYear : null,
        lastYear: Number.isFinite(lastYear) && lastYear > 0 ? lastYear : null,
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
      }
    })

    return teachers.sort((a, b) => a.initials.localeCompare(b.initials, 'ru'))
  } catch (error) {
    console.error('Ошибка получения списка преподавателей:', error)
    return []
  }
}
