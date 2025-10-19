'use server'

import mysql from '@/lib/mysql'

export interface Building {
  building_id: number
  campus_id: number
  address?: string
  name?: string
  name_short?: string
  description?: string
  building_owner_type_id?: number
  elevators?: string
  has_elevators: boolean
  has_rampant: boolean
  is_deleted: boolean
  created_at?: number
  updated_at?: number
  campus_name?: string
  faculties?: string
  room_count?: number
}

export async function getBuildings(): Promise<Building[]> {
  try {
    const [rows] = await mysql.execute(`
      SELECT 
        b.*,
        c.name as campus_name,
        GROUP_CONCAT(DISTINCT mf.abbreviation ORDER BY mf.abbreviation SEPARATOR ', ') as faculties,
        COUNT(DISTINCT r.room_id) as room_count
      FROM building b
      LEFT JOIN campus c ON b.campus_id = c.campus_id
      LEFT JOIN room r ON b.building_id = r.building_id AND r.is_deleted = 0
      LEFT JOIN msu_faculty mf ON r.msu_faculty_id = mf.msu_faculty_id AND mf.is_deleted = 0
      WHERE b.is_deleted = 0
      GROUP BY b.building_id, b.campus_id, c.name
      ORDER BY b.building_id
    `)
    
    console.log('Raw data from MySQL:', rows) // Отладочный вывод
    
    // Преобразуем результат в типизированный массив
    const buildings = (rows as any[]).map(row => {
      console.log('Processing row:', row) // Отладка каждой строки
      return {
        building_id: row.building_id,
        campus_id: row.campus_id,
        address: row.address || '',
        name: row.name || '',
        name_short: row.name_short || '',
        description: row.description || '',
        building_owner_type_id: row.building_owner_type_id,
        elevators: row.elevators || '',
        has_elevators: Boolean(row.has_elevators),
        has_rampant: Boolean(row.has_rampant),
        is_deleted: Boolean(row.is_deleted),
        created_at: row.created_at,
        updated_at: row.updated_at,
        campus_name: row.campus_name || '',
        faculties: row.faculties || '',
        room_count: Number(row.room_count) || 0
      }
    })
    
    console.log('Processed buildings:', buildings) // Отладка результата
    return buildings
  } catch (error) {
    console.error('Ошибка получения списка зданий:', error)
    return []
  }
}