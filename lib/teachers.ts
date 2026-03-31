'use server'

import { getDbPool, sql } from '@/lib/db'

export interface Teacher {
  prepod_id: number  // Добавляем ID преподавателя
  Last_Name: string
  First_Name: string
  Second_Name: string
  First_Year?: number | null
  Last_Year?: number | null
  Start_Year?: number | null
  Count_Years: number
  Post_Name?: string | null
}

export interface TeacherDisplay {
  id: number  // Добавляем ID
  fullName: string
  initials: string
  years: number
  firstYear: number | null
  lastYear: number | null
  postName: string | null
}

export async function getTeachers(facultyId: number, subjectName: string): Promise<TeacherDisplay[]> {
  try {
    const pool = await getDbPool()
    const result = await pool
      .request()
      .input('Nfirm', sql.Int, facultyId)
      .input('Subj', sql.NVarChar(200), subjectName)
      .query('EXEC msu_sched.dbo.GetTeachers @Nfirm, @Subj')
    
    const teachers: TeacherDisplay[] = result.recordset.map((teacher: Teacher) => {
      // Формируем полное имя
      const fullName = `${teacher.Last_Name.trim()} ${teacher.First_Name.trim()} ${teacher.Second_Name.trim()}`
      
      // Формируем инициалы
      const firstInitial = teacher.First_Name.trim().charAt(0)
      const secondInitial = teacher.Second_Name.trim().charAt(0)
      const initials = `${teacher.Last_Name.trim()} ${firstInitial}.${secondInitial}.`
      
      const firstYear = Number(teacher.First_Year)
      const lastYearCandidate = teacher.Last_Year ?? teacher.Start_Year
      const lastYear = Number(lastYearCandidate)

      return {
        id: teacher.prepod_id,
        fullName,
        initials,
        years: teacher.Count_Years,
        firstYear: Number.isFinite(firstYear) ? firstYear : null,
        lastYear: Number.isFinite(lastYear) ? lastYear : null,
        postName: typeof teacher.Post_Name === 'string' && teacher.Post_Name.trim() ? teacher.Post_Name.trim() : null
      }
    })
    
    // Сортируем по фамилии
    return teachers.sort((a, b) => a.initials.localeCompare(b.initials, 'ru'))
    
  } catch (error) {
    console.error('Ошибка получения списка преподавателей:', error)
    return []
  }
}