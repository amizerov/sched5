'use server'

import type { ResultSetHeader, RowDataPacket } from 'mysql2'
import { AuthorizationError, authorize } from '@/lib/auth/authorization'
import mysql from '@/lib/mysql'

export async function getBuildingCreateOptions(): Promise<Array<{ id: number; name: string }> | null> {
  try {
    await authorize({ permission: 'building.create', resource: { type: 'university' } })
  } catch (error) {
    if (error instanceof AuthorizationError && (error.code === 'FORBIDDEN' || error.code === 'UNAUTHENTICATED')) return null
    throw error
  }

  const [campuses] = await mysql.query<Array<RowDataPacket & { id: number; name: string }>>(`
    SELECT campus_id AS id, name
    FROM campus
    WHERE is_deleted = 0 AND TRIM(name) <> ''
    ORDER BY name, campus_id
  `)
  return campuses.map(({ id, name }) => ({ id, name }))
}

export async function createAudfondBuilding(formData: FormData): Promise<
  { success: true; buildingId: number } | { success: false; message: string }
> {
  try {
    await authorize({ permission: 'building.create', resource: { type: 'university' } })
    const campusId = Number(formData.get('campusId'))
    const name = String(formData.get('name') ?? '').trim().replace(/\s+/g, ' ')
    const shortName = String(formData.get('shortName') ?? '').trim().replace(/\s+/g, ' ')
    const address = String(formData.get('address') ?? '').trim()
    const description = String(formData.get('description') ?? '').trim() || null

    if (!Number.isSafeInteger(campusId) || campusId <= 0 || campusId > 2_147_483_647) {
      return { success: false, message: 'Выберите кампус.' }
    }
    if (!name || name.length > 150 || !shortName || shortName.length > 30) {
      return { success: false, message: 'Укажите полное название до 150 символов и краткое до 30 символов.' }
    }
    if (!address || address.length > 255 || (description && description.length > 255)) {
      return { success: false, message: 'Укажите адрес. Адрес и описание могут содержать до 255 символов каждое.' }
    }

    const connection = await mysql.getConnection()
    try {
      await connection.beginTransaction()
      // The campus row serializes concurrent creates for the same campus.
      const [campuses] = await connection.execute<RowDataPacket[]>(`
        SELECT campus_id FROM campus
        WHERE campus_id = ? AND is_deleted = 0 AND TRIM(name) <> ''
        FOR UPDATE
      `, [campusId])
      if (!campuses.length) {
        await connection.rollback()
        return { success: false, message: 'Выбранный кампус больше недоступен.' }
      }

      const [existing] = await connection.execute<RowDataPacket[]>(`
        SELECT building_id
        FROM building
        WHERE campus_id = ? AND is_deleted = 0 AND (TRIM(name) = ? OR TRIM(name_short) = ?)
        LIMIT 1
      `, [campusId, name, shortName])
      if (existing.length) {
        await connection.rollback()
        return { success: false, message: 'В этом кампусе уже есть корпус с таким полным или кратким названием.' }
      }

      const [result] = await connection.execute<ResultSetHeader>(`
        INSERT INTO building (
          campus_id, name, name_short, address, description,
          sched5_created, is_deleted, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 1, 0, UNIX_TIMESTAMP(), UNIX_TIMESTAMP())
      `, [campusId, name, shortName, address, description])
      await connection.commit()
      return { success: true, buildingId: result.insertId }
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  } catch (error) {
    if (error instanceof AuthorizationError) return { success: false, message: 'Для создания корпуса нужна роль с разрешением на добавление корпусов.' }
    console.error('createAudfondBuilding error:', error)
    return { success: false, message: 'Не удалось создать корпус. Проверьте данные и повторите попытку.' }
  }
}
