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

export interface BuildingRoom {
  room_id: number
  room_number?: string
  room_name?: string
  floor_min?: number | null
  floor_max?: number | null
  area?: number | null
  is_fit_for_disabled: boolean
  faculty_name?: string
  capacity?: number | null
  capacity_types?: string
}

export interface BuildingDetails extends Building {
  accessible_room_count: number
  min_floor?: number | null
  max_floor?: number | null
  rooms: BuildingRoom[]
}

export async function getBuildings(facultyId?: number | null): Promise<Building[]> {
  try {
    const normalizedFacultyId = Number(facultyId)
    const hasFacultyFilter = Number.isFinite(normalizedFacultyId) && normalizedFacultyId > 0
    const params = hasFacultyFilter ? [normalizedFacultyId] : []

    const [rows] = await mysql.execute(`
      SELECT 
        b.*,
        c.name as campus_name,
        GROUP_CONCAT(DISTINCT mf.abbreviation ORDER BY mf.abbreviation SEPARATOR ', ') as faculties,
        COUNT(DISTINCT r.room_id) as room_count
      FROM building b
      LEFT JOIN campus c ON b.campus_id = c.campus_id
      LEFT JOIN room r ON b.building_id = r.building_id AND r.is_deleted = 0${hasFacultyFilter ? ' AND r.msu_faculty_id = ?' : ''}
      LEFT JOIN msu_faculty mf ON r.msu_faculty_id = mf.msu_faculty_id AND mf.is_deleted = 0
      WHERE b.is_deleted = 0
      GROUP BY b.building_id, b.campus_id, c.name
      ${hasFacultyFilter ? 'HAVING COUNT(DISTINCT r.room_id) > 0' : ''}
      ORDER BY b.building_id
    `, params)
    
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

export async function getBuildingDetails(buildingId: number): Promise<BuildingDetails | null> {
  try {
    const [buildingRows] = await mysql.execute(
      `
        SELECT
          b.*,
          c.name AS campus_name,
          GROUP_CONCAT(DISTINCT mf.abbreviation ORDER BY mf.abbreviation SEPARATOR ', ') AS faculties,
          COUNT(DISTINCT r.room_id) AS room_count,
          SUM(CASE WHEN r.is_fit_for_disabled = 1 THEN 1 ELSE 0 END) AS accessible_room_count,
          MIN(r.floor_min) AS min_floor,
          MAX(r.floor_max) AS max_floor
        FROM building b
        LEFT JOIN campus c ON b.campus_id = c.campus_id
        LEFT JOIN room r ON b.building_id = r.building_id AND r.is_deleted = 0
        LEFT JOIN msu_faculty mf ON r.msu_faculty_id = mf.msu_faculty_id AND mf.is_deleted = 0
        WHERE b.is_deleted = 0 AND b.building_id = ?
        GROUP BY b.building_id, b.campus_id, c.name
      `,
      [buildingId]
    )

    const buildingRow = (buildingRows as any[])[0]
    if (!buildingRow) {
      return null
    }

    const [roomRows] = await mysql.execute(
      `
        SELECT
          r.room_id,
          r.room_number,
          r.name AS room_name,
          r.floor_min,
          r.floor_max,
          r.area,
          r.is_fit_for_disabled,
          mf.name AS faculty_name,
          MAX(CASE WHEN rctp.is_primary = 1 THEN rctp.seats_number END) AS capacity,
          GROUP_CONCAT(DISTINCT ct.name_short ORDER BY ct.name_short SEPARATOR ', ') AS capacity_types
        FROM room r
        LEFT JOIN msu_faculty mf ON r.msu_faculty_id = mf.msu_faculty_id AND mf.is_deleted = 0
        LEFT JOIN room_capacity_type_pivot rctp
          ON rctp.room_id = r.room_id
         AND rctp.is_deleted = 0
        LEFT JOIN capacity_type ct ON ct.capacity_type_id = rctp.capacity_type_id
        WHERE r.is_deleted = 0 AND r.building_id = ?
        GROUP BY
          r.room_id,
          r.room_number,
          r.name,
          r.floor_min,
          r.floor_max,
          r.area,
          r.is_fit_for_disabled,
          mf.name
        ORDER BY
          COALESCE(r.floor_min, 999),
          COALESCE(r.room_number, r.name, '')
      `,
      [buildingId]
    )

    return {
      building_id: buildingRow.building_id,
      campus_id: buildingRow.campus_id,
      address: buildingRow.address || '',
      name: buildingRow.name || '',
      name_short: buildingRow.name_short || '',
      description: buildingRow.description || '',
      building_owner_type_id: buildingRow.building_owner_type_id,
      elevators: buildingRow.elevators || '',
      has_elevators: Boolean(buildingRow.has_elevators),
      has_rampant: Boolean(buildingRow.has_rampant),
      is_deleted: Boolean(buildingRow.is_deleted),
      created_at: buildingRow.created_at,
      updated_at: buildingRow.updated_at,
      campus_name: buildingRow.campus_name || '',
      faculties: buildingRow.faculties || '',
      room_count: Number(buildingRow.room_count) || 0,
      accessible_room_count: Number(buildingRow.accessible_room_count) || 0,
      min_floor: buildingRow.min_floor == null ? null : Number(buildingRow.min_floor),
      max_floor: buildingRow.max_floor == null ? null : Number(buildingRow.max_floor),
      rooms: (roomRows as any[]).map((row) => ({
        room_id: row.room_id,
        room_number: row.room_number || '',
        room_name: row.room_name || '',
        floor_min: row.floor_min == null ? null : Number(row.floor_min),
        floor_max: row.floor_max == null ? null : Number(row.floor_max),
        area: row.area == null ? null : Number(row.area),
        is_fit_for_disabled: Boolean(row.is_fit_for_disabled),
        faculty_name: row.faculty_name || '',
        capacity: row.capacity == null ? null : Number(row.capacity),
        capacity_types: row.capacity_types || ''
      }))
    }
  } catch (error) {
    console.error('Ошибка получения деталей здания:', error)
    return null
  }
}