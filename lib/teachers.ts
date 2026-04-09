'use server'

import { getDbPool, sql } from '@/lib/db'

export interface Teacher {
  prepod_id: number
  Last_Name: string
  First_Name: string
  Second_Name: string
  First_Year?: number | null
  Last_Year?: number | null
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
  postName: string | null
  currentDeptNum: string | null
  deptSource: 'requested' | 'fallback' | null
  currentFacultyId: number | null
  currentFacultyName: string | null
  lastSubjectFacultyYear: number | null
  lastSubjectFacultyId: number | null
  lastSubjectFacultyName: string | null
}

export async function getTeachers(facultyId: number, subjectName: string): Promise<TeacherDisplay[]> {
  return _execTeachers('EXEC msu_sched.dbo.GetTeachers @Nfirm, @Subj', facultyId, subjectName)
}

export async function getTeachers1(facultyId: number, subjectName: string): Promise<TeacherDisplay[]> {
  return _execTeachers('EXEC msu_sched.dbo.GetTeachers1 @Nfirm, @Subj', facultyId, subjectName)
}

export async function getTeachers2(facultyId: number, subjectName: string): Promise<TeacherDisplay[]> {
  return _execTeachers('EXEC msu_sched.dbo.GetTeachers2 @Nfirm, @Subj', facultyId, subjectName)
}

export async function getTeachers3(facultyId: number, subjectName: string): Promise<TeacherDisplay[]> {
  return _execTeachers('EXEC msu_sched.dbo.GetTeachers3 @Nfirm, @Subj', facultyId, subjectName)
}

async function _execTeachers(query: string, facultyId: number, subjectName: string): Promise<TeacherDisplay[]> {
  try {
    const pool = await getDbPool()
    const result = await pool
      .request()
      .input('Nfirm', sql.Int, facultyId)
      .input('Subj', sql.NVarChar(200), subjectName)
      .query(query)
    
    const teachers: TeacherDisplay[] = result.recordset.map((teacher: Teacher) => {
      const fullName = `${teacher.Last_Name.trim()} ${teacher.First_Name.trim()} ${teacher.Second_Name.trim()}`
      const firstInitial = teacher.First_Name.trim().charAt(0)
      const secondInitial = teacher.Second_Name.trim().charAt(0)
      const initials = `${teacher.Last_Name.trim()} ${firstInitial}.${secondInitial}.`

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
        postName: typeof teacher.Post_Name === 'string' && teacher.Post_Name.trim() ? teacher.Post_Name.trim() : null,
        currentDeptNum: teacher.current_dept_num != null ? String(teacher.current_dept_num) : null,
        deptSource,
        currentFacultyId: Number.isFinite(currentFacultyId) && currentFacultyId > 0 ? currentFacultyId : null,
        currentFacultyName: typeof teacher.Current_Faculty_Name === 'string' && teacher.Current_Faculty_Name.trim() ? teacher.Current_Faculty_Name.trim() : null,
        lastSubjectFacultyYear: Number.isFinite(lastSubjectFacultyYear) && lastSubjectFacultyYear > 0 ? lastSubjectFacultyYear : null,
        lastSubjectFacultyId: Number.isFinite(lastSubjectFacultyId) && lastSubjectFacultyId > 0 ? lastSubjectFacultyId : null,
        lastSubjectFacultyName: typeof teacher.Last_Subject_Faculty_Name === 'string' && teacher.Last_Subject_Faculty_Name.trim() ? teacher.Last_Subject_Faculty_Name.trim() : null,
      }
    })
    
    // Сортируем по фамилии
    return teachers.sort((a, b) => a.initials.localeCompare(b.initials, 'ru'))
    
  } catch (error) {
    console.error('Ошибка получения списка преподавателей:', error)
    return []
  }
}