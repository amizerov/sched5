'use server'

import { getDbPool } from './db';
import sql from 'mssql';

// Интерфейс для предмета из БД
export interface Subject {
  Subject_ID: number
  Subject_Name: string
  Num_Term: number
  Lect_Hours: number
  Sem_Hours: number
  Lab_Hours: number
  Pract_Hours: number
  Plan_ID?: number
  Plan_Name?: string
  Sub_Plan_ID?: number
  Sub_Plan_Name?: string
  Display_Name?: string // Для отображения с программой
}

// Функция для получения предметов из БД через процедуру am_GetSubjects
export async function getSubjects(
  facultyId: number,
  yearEnter: number,
  yearStudy: number,
  semester: number
): Promise<{ success: boolean; subjects?: Subject[]; error?: string }> {
  try {
    console.log('Вызов getSubjects с параметрами:', {
      facultyId,
      yearEnter,
      yearStudy,
      semester
    });

    const pool = await getDbPool();
    
    // Вызов хранимой процедуры am_GetSubjects
    const request = pool.request();
    request.input('Nfirm', sql.Int, facultyId);        // INT тип
    request.input('Year_Enter', sql.Int, yearEnter);    // INT тип
    request.input('Year_Study', sql.Int, yearStudy);    // INT тип
    request.input('Semester', sql.Int, semester);       // INT тип
    
    console.log('Выполнение процедуры am_GetSubjects...');
    const result = await request.execute('am_GetSubjects');
    
    console.log('Результат процедуры:', result.recordset);
    
    return {
      success: true,
      subjects: result.recordset || []
    };
  } catch (error) {
    console.error('Ошибка получения предметов:', error);
    return {
      success: false,
      error: `Не удалось загрузить предметы из базы данных: ${error instanceof Error ? error.message : 'Unknown error'}`
    };
  }
}