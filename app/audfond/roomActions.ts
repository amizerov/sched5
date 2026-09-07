'use server';

import { authorize } from '@/lib/auth/authorization';
import mysql from '@/lib/mysql';
import { getAllRoomOptions, type RoomOption } from '@/lib/rooms';
import type { BuildingRoom } from './actions';

export type RoomFacultyOption = {
  id: number;
  name: string;
  abbreviation: string;
};

export type RoomEditorData = BuildingRoom & {
  building_id: number;
  building_name: string;
  msu_faculty_id: number | null;
  comment: string;
  version: string;
  primary_capacity_pivot_id: number | null;
  faculties: RoomFacultyOption[];
};

export type SaveRoomInput = {
  roomId: number;
  version: string;
  roomNumber: string;
  roomName: string;
  floorMin: number | null;
  floorMax: number | null;
  area: number | null;
  facultyId: number | null;
  isFitForDisabled: boolean;
  comment: string;
  primaryCapacityPivotId: number | null;
  capacity: number | null;
};

export type RoomEditorActionResult =
  | { success: true; room: RoomEditorData; message?: string }
  | { success: false; message: string; conflict?: boolean };

function nullableText(value: unknown, maxLength: number): string | null {
  const normalized = String(value ?? '').trim();
  if (!normalized) return null;
  if (normalized.length > maxLength) throw new Error(`Значение не должно быть длиннее ${maxLength} символов.`);
  return normalized;
}

function nullableNumber(value: unknown, label: string, options: { integer?: boolean; min: number; max: number }): number | null {
  if (value == null || value === '') return null;
  const normalized = Number(value);
  if (!Number.isFinite(normalized) || (options.integer && !Number.isInteger(normalized))) {
    throw new Error(`${label}: укажите корректное число.`);
  }
  if (normalized < options.min || normalized > options.max) {
    throw new Error(`${label}: допустимое значение от ${options.min} до ${options.max}.`);
  }
  return normalized;
}

async function loadRoomEditorData(roomId: number): Promise<RoomEditorData | null> {
  const [roomRows] = await mysql.execute(
    `
      SELECT
        r.room_id,
        r.building_id,
        COALESCE(b.name, b.name_short, CONCAT('Здание ', b.building_id)) AS building_name,
        r.room_number,
        r.name AS room_name,
        r.floor_min,
        r.floor_max,
        r.area,
        r.is_fit_for_disabled,
        r.msu_faculty_id,
        mf.name AS faculty_name,
        r.comment,
        CAST(r.version AS CHAR) AS version,
        primary_capacity.room_capacity_type_pivot_id AS primary_capacity_pivot_id,
        primary_capacity.seats_number AS capacity,
        GROUP_CONCAT(DISTINCT ct.name_short ORDER BY ct.name_short SEPARATOR ', ') AS capacity_types
      FROM room r
      INNER JOIN building b ON b.building_id = r.building_id AND b.is_deleted = 0
      LEFT JOIN msu_faculty mf ON mf.msu_faculty_id = r.msu_faculty_id AND mf.is_deleted = 0
      LEFT JOIN room_capacity_type_pivot primary_capacity
        ON primary_capacity.room_id = r.room_id
       AND primary_capacity.is_primary = 1
       AND primary_capacity.is_deleted = 0
      LEFT JOIN room_capacity_type_pivot all_capacity
        ON all_capacity.room_id = r.room_id
       AND all_capacity.is_deleted = 0
      LEFT JOIN capacity_type ct ON ct.capacity_type_id = all_capacity.capacity_type_id
      WHERE r.room_id = ? AND r.is_deleted = 0
      GROUP BY
        r.room_id, r.building_id, b.name, b.name_short, b.building_id,
        r.room_number, r.name, r.floor_min, r.floor_max, r.area,
        r.is_fit_for_disabled, r.msu_faculty_id, mf.name, r.comment, r.version,
        primary_capacity.room_capacity_type_pivot_id, primary_capacity.seats_number
    `,
    [roomId]
  );

  const room = (roomRows as any[])[0];
  if (!room) return null;

  const [facultyRows] = await mysql.execute(`
    SELECT msu_faculty_id, name, abbreviation
    FROM msu_faculty
    WHERE is_deleted = 0
    ORDER BY name
  `);

  return {
    room_id: Number(room.room_id),
    building_id: Number(room.building_id),
    building_name: room.building_name || '',
    room_number: room.room_number || '',
    room_name: room.room_name || '',
    floor_min: room.floor_min == null ? null : Number(room.floor_min),
    floor_max: room.floor_max == null ? null : Number(room.floor_max),
    area: room.area == null ? null : Number(room.area),
    is_fit_for_disabled: Boolean(room.is_fit_for_disabled),
    msu_faculty_id: room.msu_faculty_id == null ? null : Number(room.msu_faculty_id),
    faculty_name: room.faculty_name || '',
    comment: room.comment || '',
    version: String(room.version),
    primary_capacity_pivot_id: room.primary_capacity_pivot_id == null ? null : Number(room.primary_capacity_pivot_id),
    capacity: room.capacity == null ? null : Number(room.capacity),
    capacity_types: room.capacity_types || '',
    faculties: (facultyRows as any[]).map((faculty) => ({
      id: Number(faculty.msu_faculty_id),
      name: faculty.name || '',
      abbreviation: faculty.abbreviation || ''
    }))
  };
}

export async function getRoomEditorData(roomIdValue: number): Promise<RoomEditorActionResult> {
  try {
    const roomId = Number(roomIdValue);
    if (!Number.isSafeInteger(roomId) || roomId <= 0) return { success: false, message: 'Некорректный идентификатор аудитории.' };
    const room = await loadRoomEditorData(roomId);
    return room
      ? { success: true, room }
      : { success: false, message: 'Аудитория не найдена.' };
  } catch (error) {
    console.error('getRoomEditorData error:', error);
    return { success: false, message: 'Не удалось загрузить аудиторию.' };
  }
}

export async function saveRoomEditorData(input: SaveRoomInput): Promise<RoomEditorActionResult> {
  try {
    await authorize({ permission: 'rules.manage' });

    const roomId = Number(input.roomId);
    if (!Number.isSafeInteger(roomId) || roomId <= 0) return { success: false, message: 'Некорректный идентификатор аудитории.' };
    const version = String(input.version ?? '').trim();
    if (!/^\d+$/.test(version)) return { success: false, message: 'Некорректная версия данных. Обновите аудиторию.' };

    const roomNumber = nullableText(input.roomNumber, 50);
    const roomName = nullableText(input.roomName, 100);
    if (!roomNumber && !roomName) return { success: false, message: 'Укажите номер или название аудитории.' };

    const floorMin = nullableNumber(input.floorMin, 'Нижний этаж', { integer: true, min: -32768, max: 32767 });
    const floorMax = nullableNumber(input.floorMax, 'Верхний этаж', { integer: true, min: -32768, max: 32767 });
    if (floorMin != null && floorMax != null && floorMax < floorMin) {
      return { success: false, message: 'Верхний этаж не может быть ниже нижнего.' };
    }
    const area = nullableNumber(input.area, 'Площадь', { min: 0, max: 9999999.99 });
    const facultyId = nullableNumber(input.facultyId, 'Факультет', { integer: true, min: 1, max: 2147483647 });
    const comment = nullableText(input.comment, 255);
    const primaryCapacityPivotId = nullableNumber(input.primaryCapacityPivotId, 'Тип вместимости', { integer: true, min: 1, max: 2147483647 });
    const capacity = nullableNumber(input.capacity, 'Вместимость', { integer: true, min: 0, max: 2147483647 });

    const connection = await mysql.getConnection();
    try {
      await connection.beginTransaction();

      if (facultyId != null) {
        const [facultyRows] = await connection.execute(
          'SELECT msu_faculty_id FROM msu_faculty WHERE msu_faculty_id = ? AND is_deleted = 0',
          [facultyId]
        );
        if ((facultyRows as any[]).length === 0) throw new Error('Выбранный факультет не найден.');
      }

      const [updateResult] = await connection.execute(
        `
          UPDATE room
          SET room_number = ?,
              name = ?,
              floor_min = ?,
              floor_max = ?,
              area = ?,
              msu_faculty_id = ?,
              is_fit_for_disabled = ?,
              comment = ?,
              updated_at = UNIX_TIMESTAMP(),
              version = version + 1
          WHERE room_id = ? AND is_deleted = 0 AND version = ?
        `,
        [roomNumber, roomName, floorMin, floorMax, area, facultyId, input.isFitForDisabled ? 1 : 0, comment, roomId, version]
      );

      if (Number((updateResult as any).affectedRows) !== 1) {
        await connection.rollback();
        return { success: false, conflict: true, message: 'Аудитория уже изменена другим пользователем. Закройте редактор и откройте её снова.' };
      }

      if (primaryCapacityPivotId != null) {
        const [capacityResult] = await connection.execute(
          `
            UPDATE room_capacity_type_pivot
            SET seats_number = ?
            WHERE room_capacity_type_pivot_id = ?
              AND room_id = ?
              AND is_primary = 1
              AND is_deleted = 0
          `,
          [capacity, primaryCapacityPivotId, roomId]
        );
        if (Number((capacityResult as any).affectedRows) !== 1) {
          throw new Error('Основной тип вместимости изменился. Откройте аудиторию заново.');
        }
      }

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    const room = await loadRoomEditorData(roomId);
    if (!room) throw new Error('Сохранённая аудитория не найдена.');
    return { success: true, room, message: 'Аудитория сохранена.' };
  } catch (error) {
    console.error('saveRoomEditorData error:', error);
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось сохранить аудиторию.' };
  }
}

export async function fetchRoomOptions(facultyId?: number): Promise<{
  success: boolean;
  rooms?: RoomOption[];
  error?: string;
}> {
  try {
    const rooms = await getAllRoomOptions(facultyId);
    return { success: true, rooms };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Не удалось загрузить список аудиторий';
    console.warn('[roomActions] failed to load rooms:', message);
    return {
      success: false,
      error: message
    };
  }
}
