'use server'

import { sql } from '@/lib/db'

export interface Teacher {
  prepod_id: number  // Добавляем ID преподавателя
  Last_Name: string
  First_Name: string
  Second_Name: string
  Count_Years: number
}

export interface TeacherDisplay {
  id: number  // Добавляем ID
  fullName: string
  initials: string
  years: number
}

export async function getTeachers(facultyId: number, subjectName: string): Promise<TeacherDisplay[]> {
  try {
    // Вызываем процедуру GetTeachers из базы msu_sched с параметрами
    const result = await sql.query`EXEC msu_sched..GetTeachers ${facultyId}, ${subjectName}`
    
    const teachers: TeacherDisplay[] = result.recordset.map((teacher: Teacher) => {
      // Формируем полное имя
      const fullName = `${teacher.Last_Name.trim()} ${teacher.First_Name.trim()} ${teacher.Second_Name.trim()}`
      
      // Формируем инициалы
      const firstInitial = teacher.First_Name.trim().charAt(0)
      const secondInitial = teacher.Second_Name.trim().charAt(0)
      const initials = `${teacher.Last_Name.trim()} ${firstInitial}.${secondInitial}.`
      
      return {
        id: teacher.prepod_id,
        fullName,
        initials,
        years: teacher.Count_Years
      }
    })
    
    // Сортируем по фамилии
    return teachers.sort((a, b) => a.initials.localeCompare(b.initials, 'ru'))
    
  } catch (error) {
    console.error('Ошибка получения списка преподавателей:', error)
    return []
  }
}