'use server';

import { getDbPool } from '@/lib/db';
import sql from 'mssql';

export interface Faculty {
  Nfirm: number;
  Firm_Name: string;
}

export interface GroupData {
  Sub_Plan_ID: number;
  'Год поступления': number;
  Курс: number;
  Группа: string;
  Форма: string;
  Тип: string;
  План: string;
  Подплан: string;
  Num: number;
  Специальность: string;
  Студентов: number;
}

export async function getFaculties(): Promise<Faculty[]> {
  try {
    const pool = await getDbPool();
    
    const result = await pool.request().query(`
      SELECT DISTINCT f.Nfirm, f.Firm_Name
      FROM Firm f
      WHERE f.FK_Type_Firm = 3 AND f.NFirm_Parent = 99
      ORDER BY f.Nfirm
    `);
    
    return result.recordset;
  } catch (error) {
    console.error('Ошибка получения факультетов:', error);
    return [];
  }
}

export async function getGroups(facu: number, year: number): Promise<GroupData[]> {
  try {
    // Валидация параметров
    if (!facu || facu <= 0) {
      console.warn('Неверный параметр факультета:', facu);
      return [];
    }
    
    if (!year || year < 2000 || year > new Date().getFullYear() + 10) {
      console.warn('Неверный параметр года:', year);
      return [];
    }

    console.log(`Запрос групп: Факультет=${facu}, Год=${year}`);
    const pool = await getDbPool();
    
    const result = await pool.request()
      .input('Facu', sql.Int, facu)
      .input('Year', sql.Int, year)
      .query('EXEC dbo.am_Groups @Facu, @Year');
    
    console.log(`Получено групп: ${result.recordset?.length || 0}`);
    return result.recordset || [];
  } catch (error) {
    console.error('Ошибка получения групп:', error);
    console.error(`Параметры запроса: Факультет=${facu}, Год=${year}`);
    return [];
  }
}