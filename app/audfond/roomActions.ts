'use server';

import { authorize } from '@/lib/auth/authorization';
import { getDbPool, sql } from '@/lib/db';
import mysql from '@/lib/mysql';
import { getAllRoomOptions, type RoomOption } from '@/lib/rooms';
import type { BuildingRoom } from './actions';

export type RoomFacultyOption = {
  id: number;
  name: string;
  abbreviation: string;
};

export type RoomBuildingOption = {
  id: number;
  name: string;
  shortName: string;
  campusName: string;
};

export type RoomCapacityTypeOption = {
  id: number;
  name: string;
  nameShort: string;
};

export type RoomEquipmentItem = {
  id: number;
  equipmentId: number;
  equipmentStatusId: number;
  name: string;
  typeName: string;
  quantity: number;
  statusName: string;
  comment: string;
};

export type RoomEquipmentOption = {
  id: number;
  name: string;
  typeName: string;
};

export type RoomEquipmentStatusOption = {
  id: number;
  name: string;
};

export type RoomEditorData = BuildingRoom & {
  building_id: number;
  building_name: string;
  msu_faculty_id: number | null;
  rectorateManaged: boolean;
  accessFaculties: RoomFacultyOption[];
  comment: string;
  version: string;
  primary_capacity_pivot_id: number | null;
  capacity_type_id: number | null;
  faculties: RoomFacultyOption[];
  buildings: RoomBuildingOption[];
  capacityTypeOptions: RoomCapacityTypeOption[];
  equipment: RoomEquipmentItem[];
  equipmentOptions: RoomEquipmentOption[];
  equipmentStatusOptions: RoomEquipmentStatusOption[];
};

export type SaveRoomEquipmentInput = {
  roomId: number;
  pivotId: number | null;
  equipmentId: number;
  quantity: number;
  equipmentStatusId: number;
  comment: string;
};

export type NewRoomEquipmentInput = {
  equipmentId: number;
  quantity: number;
  equipmentStatusId: number;
  comment: string;
};

export type RoomEquipmentActionResult =
  | { success: true; equipment: RoomEquipmentItem[]; message: string }
  | { success: false; message: string };

export type SaveRoomInput = {
  roomId: number | null;
  buildingId: number;
  version: string;
  roomNumber: string;
  roomName: string;
  area: number | null;
  floor: number | null;
  twoFloors?: boolean;
  facultyId: number | null;
  rectorateManaged: boolean;
  accessFacultyIds: number[];
  comment: string;
  primaryCapacityPivotId: number | null;
  capacityTypeId: number | null;
  capacity: number | null;
  equipment?: NewRoomEquipmentInput[];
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

function mapRoomFacultyOption(row: Record<string, unknown>): RoomFacultyOption {
  return {
    id: Number(row.NFirm),
    name: String(row.Firm_Name ?? '').trim(),
    abbreviation: String(row.Short_Name ?? '').trim()
  };
}

async function loadRoomFacultyOptions(): Promise<RoomFacultyOption[]> {
  const pool = await getDbPool();
  const result = await pool.request().query(`
    SELECT
      f.NFirm,
      LTRIM(RTRIM(f.Firm_Name)) AS Firm_Name,
      LEFT(LTRIM(RTRIM(ISNULL(f.Short_Name, N''))), 20) AS Short_Name
    FROM NewStud.dbo.Firm AS f
    WHERE f.FK_Type_Firm = 3
    ORDER BY f.NFirm
  `);
  return (result.recordset as Array<Record<string, unknown>>).map(mapRoomFacultyOption);
}

async function loadRoomFacultyOption(facultyId: number): Promise<RoomFacultyOption | null> {
  const pool = await getDbPool();
  const result = await pool.request()
    .input('faculty_id', sql.Int, facultyId)
    .query(`
      SELECT TOP (1)
        f.NFirm,
        LTRIM(RTRIM(f.Firm_Name)) AS Firm_Name,
        LEFT(LTRIM(RTRIM(ISNULL(f.Short_Name, N''))), 20) AS Short_Name
      FROM NewStud.dbo.Firm AS f
      WHERE f.NFirm = @faculty_id
        AND f.FK_Type_Firm = 3
    `);
  const row = result.recordset[0] as Record<string, unknown> | undefined;
  return row ? mapRoomFacultyOption(row) : null;
}

async function loadRoomBuildingOptions(): Promise<RoomBuildingOption[]> {
  const [rows] = await mysql.execute(`
    SELECT
      b.building_id,
      COALESCE(NULLIF(TRIM(b.name), ''), NULLIF(TRIM(b.name_short), ''), CONCAT('Здание ', b.building_id)) AS building_name,
      COALESCE(NULLIF(TRIM(b.name_short), ''), '') AS building_short_name,
      COALESCE(NULLIF(TRIM(c.name), ''), 'Не определён') AS campus_name
    FROM building AS b
    LEFT JOIN campus AS c ON c.campus_id = b.campus_id
    WHERE b.is_deleted = 0
    ORDER BY campus_name, building_name, b.building_id
  `);
  return (rows as Array<Record<string, unknown>>).map((building) => ({
    id: Number(building.building_id),
    name: String(building.building_name ?? '').trim(),
    shortName: String(building.building_short_name ?? '').trim(),
    campusName: String(building.campus_name ?? '').trim() || 'Не определён'
  }));
}

async function loadRoomEquipment(roomId: number): Promise<RoomEquipmentItem[]> {
  const [rows] = await mysql.execute(
    `
      SELECT
        rep.room_equipment_pivot_id,
        rep.equipment_status_id,
        e.equipment_id,
        e.name AS equipment_name,
        COALESCE(et.name, '') AS equipment_type_name,
        rep.quantity,
        COALESCE(es.name, '') AS equipment_status_name,
        COALESCE(rep.comment, '') AS equipment_comment
      FROM room_equipment_pivot AS rep
      INNER JOIN equipment AS e
        ON e.equipment_id = rep.equipment_id
       AND e.is_deleted = 0
      LEFT JOIN equipment_type AS et
        ON et.equipment_type_id = e.equipment_type_id
       AND et.is_deleted = 0
      LEFT JOIN equipment_status AS es
        ON es.equipment_status_id = rep.equipment_status_id
      WHERE rep.room_id = ?
        AND rep.is_deleted = 0
      ORDER BY et.name, e.name, rep.room_equipment_pivot_id
    `,
    [roomId]
  );

  return (rows as any[]).map((item) => ({
    id: Number(item.room_equipment_pivot_id),
    equipmentId: Number(item.equipment_id),
    equipmentStatusId: Number(item.equipment_status_id),
    name: item.equipment_name || '',
    typeName: item.equipment_type_name || '',
    quantity: Number(item.quantity) || 0,
    statusName: item.equipment_status_name || '',
    comment: item.equipment_comment || ''
  }));
}

async function loadRoomEquipmentOptions(): Promise<RoomEquipmentOption[]> {
  const [rows] = await mysql.execute(`
    SELECT
      e.equipment_id,
      e.name,
      COALESCE(et.name, '') AS equipment_type_name
    FROM equipment AS e
    LEFT JOIN equipment_type AS et
      ON et.equipment_type_id = e.equipment_type_id
     AND et.is_deleted = 0
    WHERE e.is_deleted = 0
    ORDER BY et.name, e.name, e.equipment_id
  `);
  return (rows as any[]).map((item) => ({
    id: Number(item.equipment_id),
    name: item.name || '',
    typeName: item.equipment_type_name || ''
  }));
}

async function loadRoomEquipmentStatusOptions(): Promise<RoomEquipmentStatusOption[]> {
  const [rows] = await mysql.execute(`
    SELECT equipment_status_id, name
    FROM equipment_status
    ORDER BY equipment_status_id
  `);
  return (rows as any[]).map((item) => ({
    id: Number(item.equipment_status_id),
    name: item.name || ''
  }));
}

async function authorizeRoomManagement(roomId: number): Promise<{ buildingId: number } | null> {
  const [rows] = await mysql.execute(
    'SELECT building_id FROM room WHERE room_id = ? AND is_deleted = 0 LIMIT 1',
    [roomId]
  );
  const row = (rows as any[])[0];
  if (!row) return null;
  const buildingId = Number(row.building_id);
  await authorize({ permission: 'room.manage', resource: { type: 'room_pool', id: buildingId } });
  return { buildingId };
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
        r.rectorate_managed,
        mf.name AS faculty_name,
        r.comment,
        CAST(r.version AS CHAR) AS version,
        primary_capacity.room_capacity_type_pivot_id AS primary_capacity_pivot_id,
        primary_capacity.capacity_type_id,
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
        r.is_fit_for_disabled, r.msu_faculty_id, r.rectorate_managed, mf.name, r.comment, r.version,
        primary_capacity.room_capacity_type_pivot_id, primary_capacity.capacity_type_id, primary_capacity.seats_number
    `,
    [roomId]
  );

  const room = (roomRows as any[])[0];
  if (!room) return null;

  const faculties = await loadRoomFacultyOptions();
  const buildings = await loadRoomBuildingOptions();
  const [capacityTypeRows] = await mysql.execute(`
    SELECT capacity_type_id, name, name_short
    FROM capacity_type
    ORDER BY capacity_type_id
  `);
  const [equipment, equipmentOptions, equipmentStatusOptions, [accessRows]] = await Promise.all([
    loadRoomEquipment(roomId),
    loadRoomEquipmentOptions(),
    loadRoomEquipmentStatusOptions(),
    mysql.execute(
      `SELECT f.msu_faculty_id, f.name, f.abbreviation
       FROM room_faculty_access AS rfa
       INNER JOIN msu_faculty AS f ON f.msu_faculty_id = rfa.msu_faculty_id
       WHERE rfa.room_id = ?
       ORDER BY f.msu_faculty_id`,
      [roomId]
    )
  ]);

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
    rectorateManaged: Number(room.rectorate_managed) === 1,
    accessFaculties: (accessRows as Array<{ msu_faculty_id: number; name: string; abbreviation: string | null }>).map((row) => ({
      id: row.msu_faculty_id,
      name: row.name,
      abbreviation: row.abbreviation || ''
    })),
    faculty_name: room.faculty_name || '',
    comment: room.comment || '',
    version: String(room.version),
    primary_capacity_pivot_id: room.primary_capacity_pivot_id == null ? null : Number(room.primary_capacity_pivot_id),
    capacity_type_id: room.capacity_type_id == null ? null : Number(room.capacity_type_id),
    capacity: room.capacity == null ? null : Number(room.capacity),
    capacity_types: room.capacity_types || '',
    faculties,
    buildings,
    capacityTypeOptions: (capacityTypeRows as any[]).map((type) => ({
      id: Number(type.capacity_type_id),
      name: type.name || '',
      nameShort: type.name_short || ''
    })),
    equipment,
    equipmentOptions,
    equipmentStatusOptions
  };
}

export async function getRoomEditorData(roomIdValue: number): Promise<RoomEditorActionResult> {
  try {
    const roomId = Number(roomIdValue);
    if (!Number.isSafeInteger(roomId) || roomId <= 0) return { success: false, message: 'Некорректный идентификатор аудитории.' };
    const room = await loadRoomEditorData(roomId);
    if (!room) return { success: false, message: 'Аудитория не найдена.' };
    await authorize({ permission: 'room.manage', resource: { type: 'room_pool', id: room.building_id } });
    return { success: true, room };
  } catch (error) {
    console.error('getRoomEditorData error:', error);
    return { success: false, message: 'Не удалось загрузить аудиторию.' };
  }
}

export async function getNewRoomEditorData(buildingIdValue: number): Promise<RoomEditorActionResult> {
  try {
    const buildingId = Number(buildingIdValue);
    if (!Number.isSafeInteger(buildingId) || buildingId <= 0) return { success: false, message: 'Некорректный идентификатор здания.' };
    const [buildingRows] = await mysql.execute(
      `SELECT building_id, COALESCE(name, name_short, CONCAT('Здание ', building_id)) AS building_name
       FROM building WHERE building_id = ? AND is_deleted = 0`,
      [buildingId]
    );
    const building = (buildingRows as any[])[0];
    if (!building) return { success: false, message: 'Здание не найдено.' };
    await authorize({ permission: 'room.manage', resource: { type: 'room_pool', id: buildingId } });

    const faculties = await loadRoomFacultyOptions();
    const buildings = await loadRoomBuildingOptions();
    const [capacityTypeRows] = await mysql.execute(`SELECT capacity_type_id, name, name_short FROM capacity_type ORDER BY capacity_type_id`);
    const [equipmentOptions, equipmentStatusOptions] = await Promise.all([
      loadRoomEquipmentOptions(),
      loadRoomEquipmentStatusOptions()
    ]);
    return {
      success: true,
      room: {
        room_id: 0,
        building_id: buildingId,
        building_name: building.building_name || '',
        room_number: '',
        room_name: '',
        floor_min: null,
        floor_max: null,
        area: null,
        is_fit_for_disabled: false,
        msu_faculty_id: null,
        rectorateManaged: false,
        accessFaculties: [],
        faculty_name: '',
        comment: '',
        version: '0',
        primary_capacity_pivot_id: null,
        capacity_type_id: null,
        capacity: null,
        capacity_types: '',
        faculties,
        buildings,
        capacityTypeOptions: (capacityTypeRows as any[]).map((type) => ({
          id: Number(type.capacity_type_id),
          name: type.name || '',
          nameShort: type.name_short || ''
        })),
        equipment: [],
        equipmentOptions,
        equipmentStatusOptions
      }
    };
  } catch (error) {
    console.error('getNewRoomEditorData error:', error);
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось подготовить новую аудиторию.' };
  }
}

export async function saveRoomEquipmentData(input: SaveRoomEquipmentInput): Promise<RoomEquipmentActionResult> {
  try {
    const roomId = Number(input.roomId);
    const pivotId = input.pivotId == null ? null : Number(input.pivotId);
    const equipmentId = Number(input.equipmentId);
    const equipmentStatusId = Number(input.equipmentStatusId);
    const quantity = Number(input.quantity);

    if (!Number.isSafeInteger(roomId) || roomId <= 0) return { success: false, message: 'Некорректная аудитория.' };
    if (pivotId != null && (!Number.isSafeInteger(pivotId) || pivotId <= 0)) return { success: false, message: 'Некорректная позиция оборудования.' };
    if (!Number.isSafeInteger(equipmentId) || equipmentId <= 0) return { success: false, message: 'Выберите оборудование.' };
    if (!Number.isSafeInteger(equipmentStatusId) || equipmentStatusId <= 0) return { success: false, message: 'Выберите статус оборудования.' };
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > 100000) return { success: false, message: 'Количество должно быть целым числом от 1 до 100000.' };
    const comment = nullableText(input.comment, 255);

    const roomContext = await authorizeRoomManagement(roomId);
    if (!roomContext) return { success: false, message: 'Аудитория не найдена.' };

    const connection = await mysql.getConnection();
    try {
      await connection.beginTransaction();

      const [equipmentRows] = await connection.execute(
        'SELECT equipment_id FROM equipment WHERE equipment_id = ? AND is_deleted = 0 LIMIT 1',
        [equipmentId]
      );
      if ((equipmentRows as any[]).length === 0) throw new Error('Выбранное оборудование не найдено.');

      const [statusRows] = await connection.execute(
        'SELECT equipment_status_id FROM equipment_status WHERE equipment_status_id = ? LIMIT 1',
        [equipmentStatusId]
      );
      if ((statusRows as any[]).length === 0) throw new Error('Выбранный статус оборудования не найден.');

      const [duplicateRows] = await connection.execute(
        `SELECT room_equipment_pivot_id
         FROM room_equipment_pivot
         WHERE room_id = ? AND equipment_id = ? AND is_deleted = 0
           ${pivotId == null ? '' : 'AND room_equipment_pivot_id <> ?'}
         LIMIT 1`,
        pivotId == null ? [roomId, equipmentId] : [roomId, equipmentId, pivotId]
      );
      if ((duplicateRows as any[]).length > 0) throw new Error('Это оборудование уже добавлено в аудиторию. Измените существующую строку.');

      if (pivotId == null) {
        await connection.execute(
          `INSERT INTO room_equipment_pivot
             (equipment_id, room_id, quantity, comment, equipment_status_id, is_deleted, is_2020)
           VALUES (?, ?, ?, ?, ?, 0, 0)`,
          [equipmentId, roomId, quantity, comment, equipmentStatusId]
        );
      } else {
        const [existingRows] = await connection.execute(
          `SELECT room_equipment_pivot_id
           FROM room_equipment_pivot
           WHERE room_equipment_pivot_id = ? AND room_id = ? AND is_deleted = 0
           LIMIT 1`,
          [pivotId, roomId]
        );
        if ((existingRows as any[]).length === 0) throw new Error('Позиция оборудования не найдена. Обновите список.');

        await connection.execute(
          `UPDATE room_equipment_pivot
           SET equipment_id = ?, quantity = ?, comment = ?, equipment_status_id = ?
           WHERE room_equipment_pivot_id = ? AND room_id = ? AND is_deleted = 0`,
          [equipmentId, quantity, comment, equipmentStatusId, pivotId, roomId]
        );
      }

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    return {
      success: true,
      equipment: await loadRoomEquipment(roomId),
      message: pivotId == null ? 'Оборудование добавлено.' : 'Оборудование изменено.'
    };
  } catch (error) {
    console.error('saveRoomEquipmentData error:', error);
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось сохранить оборудование.' };
  }
}

export async function deleteRoomEquipmentData(roomIdValue: number, pivotIdValue: number): Promise<RoomEquipmentActionResult> {
  try {
    const roomId = Number(roomIdValue);
    const pivotId = Number(pivotIdValue);
    if (!Number.isSafeInteger(roomId) || roomId <= 0) return { success: false, message: 'Некорректная аудитория.' };
    if (!Number.isSafeInteger(pivotId) || pivotId <= 0) return { success: false, message: 'Некорректная позиция оборудования.' };

    const roomContext = await authorizeRoomManagement(roomId);
    if (!roomContext) return { success: false, message: 'Аудитория не найдена.' };

    const [result] = await mysql.execute(
      `UPDATE room_equipment_pivot
       SET is_deleted = 1
       WHERE room_equipment_pivot_id = ? AND room_id = ? AND is_deleted = 0`,
      [pivotId, roomId]
    );
    if (Number((result as any).affectedRows) !== 1) return { success: false, message: 'Позиция оборудования не найдена. Обновите список.' };

    return {
      success: true,
      equipment: await loadRoomEquipment(roomId),
      message: 'Оборудование удалено.'
    };
  } catch (error) {
    console.error('deleteRoomEquipmentData error:', error);
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось удалить оборудование.' };
  }
}

export async function saveRoomEditorData(input: SaveRoomInput): Promise<RoomEditorActionResult> {
  try {
    const isCreate = input.roomId == null;
    const roomId = isCreate ? null : Number(input.roomId);
    const buildingId = Number(input.buildingId);
    if (!isCreate && (!Number.isSafeInteger(roomId) || Number(roomId) <= 0)) return { success: false, message: 'Некорректный идентификатор аудитории.' };
    if (!Number.isSafeInteger(buildingId) || buildingId <= 0) return { success: false, message: 'Некорректный идентификатор здания.' };

    const existingRoom = roomId == null ? null : await loadRoomEditorData(roomId);
    if (!isCreate && !existingRoom) return { success: false, message: 'Аудитория не найдена.' };
    await authorize({ permission: 'room.manage', resource: { type: 'room_pool', id: buildingId } });
    if (existingRoom && existingRoom.building_id !== buildingId) {
      await authorize({ permission: 'room.manage', resource: { type: 'room_pool', id: existingRoom.building_id } });
    }

    const version = String(input.version ?? '').trim();
    if (!/^\d+$/.test(version)) return { success: false, message: 'Некорректная версия данных. Обновите аудиторию.' };

    const roomNumber = nullableText(input.roomNumber, 50);
    const roomName = nullableText(input.roomName, 100);
    if (!roomNumber && !roomName) return { success: false, message: 'Укажите номер или название аудитории.' };

    const area = nullableNumber(input.area, 'Площадь', { min: 0, max: 9999999.99 });
    const floor = nullableNumber(input.floor, 'Этаж', { integer: true, min: -32768, max: 32767 });
    const twoFloors = input.twoFloors === true;
    if (twoFloors && (floor == null || floor === 32767)) {
      return { success: false, message: 'Укажите нижний этаж, чтобы задать два соседних этажа.' };
    }
    let floorMin = floor;
    let floorMax = floor == null ? null : floor + Number(twoFloors);
    if (existingRoom && floor === (existingRoom.floor_min ?? existingRoom.floor_max ?? null)) {
      const hadTwoFloors = existingRoom.floor_min != null && existingRoom.floor_max === existingRoom.floor_min + 1;
      if (input.twoFloors === undefined || twoFloors === hadTwoFloors) {
        floorMin = existingRoom.floor_min ?? null;
        floorMax = existingRoom.floor_max ?? null;
      }
    }
    const facultyId = nullableNumber(input.facultyId, 'Факультет', { integer: true, min: 1, max: 2147483647 });
    const rectorateManaged = input.rectorateManaged === true;
    if (facultyId == null && !rectorateManaged) {
      return { success: false, message: 'Укажите основной факультет или отметьте «Распоряжается ректорат».' };
    }
    if (!Array.isArray(input.accessFacultyIds) || input.accessFacultyIds.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
      return { success: false, message: 'Некорректный список факультетов с доступом.' };
    }
    const accessFacultyIds = [...new Set(input.accessFacultyIds)];
    const comment = nullableText(input.comment, 255);
    const primaryCapacityPivotId = nullableNumber(input.primaryCapacityPivotId, 'Тип вместимости', { integer: true, min: 1, max: 2147483647 });
    const capacityTypeId = nullableNumber(input.capacityTypeId, 'Тип мест', { integer: true, min: 1, max: 2147483647 });
    const capacity = nullableNumber(input.capacity, 'Вместимость', { integer: true, min: 0, max: 2147483647 });
    if (capacityTypeId == null) return { success: false, message: 'Выберите тип мест.' };
    if (capacity == null) return { success: false, message: 'Укажите вместимость.' };
    const newRoomEquipment = isCreate ? (input.equipment ?? []).map((item) => {
      const equipmentId = nullableNumber(item.equipmentId, 'Оборудование', { integer: true, min: 1, max: 2147483647 });
      const equipmentStatusId = nullableNumber(item.equipmentStatusId, 'Статус оборудования', { integer: true, min: 1, max: 2147483647 });
      const quantity = nullableNumber(item.quantity, 'Количество оборудования', { integer: true, min: 1, max: 100000 });
      if (equipmentId == null) throw new Error('Выберите оборудование.');
      if (equipmentStatusId == null) throw new Error('Выберите статус оборудования.');
      if (quantity == null) throw new Error('Укажите количество оборудования.');
      return { equipmentId, equipmentStatusId, quantity, comment: nullableText(item.comment, 255) };
    }) : [];
    if (new Set(newRoomEquipment.map((item) => item.equipmentId)).size !== newRoomEquipment.length) {
      return { success: false, message: 'Одинаковое оборудование нельзя добавить дважды.' };
    }
    const sourceFaculty = facultyId == null ? null : await loadRoomFacultyOption(facultyId);
    if (facultyId != null && !sourceFaculty) return { success: false, message: 'Выбранный факультет не найден в NewStud.' };
    const accessFaculties = accessFacultyIds.length
      ? (await loadRoomFacultyOptions()).filter((faculty) => accessFacultyIds.includes(faculty.id))
      : [];
    const knownAccessFacultyIds = new Set([
      ...accessFaculties.map((faculty) => faculty.id),
      ...(existingRoom?.accessFaculties.map((faculty) => faculty.id) ?? [])
    ]);
    if (accessFacultyIds.some((id) => !knownAccessFacultyIds.has(id))) {
      return { success: false, message: 'Один из факультетов с доступом не найден в NewStud.' };
    }
    const facultiesToSync = [...accessFaculties];
    if (sourceFaculty && !accessFacultyIds.includes(sourceFaculty.id)) facultiesToSync.push(sourceFaculty);
    facultiesToSync.sort((left, right) => left.id - right.id);

    const connection = await mysql.getConnection();
    let savedRoomId = roomId;
    try {
      await connection.beginTransaction();

      const [buildingRows] = await connection.execute('SELECT building_id FROM building WHERE building_id = ? AND is_deleted = 0', [buildingId]);
      if ((buildingRows as any[]).length === 0) throw new Error('Выбранное здание не найдено.');

      for (const faculty of facultiesToSync) {
        await connection.execute(
          `INSERT INTO msu_faculty (msu_faculty_id, name, abbreviation, is_deleted)
           VALUES (?, ?, ?, 0)
           ON DUPLICATE KEY UPDATE
             name = ?,
             abbreviation = ?,
             is_deleted = 0`,
          [
            faculty.id,
            faculty.name,
            faculty.abbreviation || null,
            faculty.name,
            faculty.abbreviation || null
          ]
        );
      }

      const [capacityTypeRows] = await connection.execute('SELECT capacity_type_id FROM capacity_type WHERE capacity_type_id = ?', [capacityTypeId]);
      if ((capacityTypeRows as any[]).length === 0) throw new Error('Выбранный тип мест не найден.');

      if (roomNumber) {
        const [duplicateRows] = await connection.execute(
          `SELECT room_id FROM room
           WHERE building_id = ? AND TRIM(room_number) = ? AND is_deleted = 0
             ${roomId == null ? '' : 'AND room_id <> ?'}
           LIMIT 1`,
          roomId == null ? [buildingId, roomNumber] : [buildingId, roomNumber, roomId]
        );
        if ((duplicateRows as any[]).length > 0) throw new Error('В этом здании уже есть аудитория с таким номером.');
      }

      if (roomId == null) {
        const [insertResult] = await connection.execute(
          `INSERT INTO room
             (building_id, room_number, name, floor_min, floor_max, room_status_id, comment, is_unassigned,
              is_fit_for_disabled, is_deleted, created_at, updated_at, version, area, msu_faculty_id, rectorate_managed, room_type_id)
           VALUES (?, ?, ?, ?, ?, 1, ?, 0, 0, 0, UNIX_TIMESTAMP(), UNIX_TIMESTAMP(), 0, ?, ?, ?, 1)`,
          [buildingId, roomNumber, roomName, floorMin, floorMax, comment, area, facultyId, Number(rectorateManaged)]
        );
        savedRoomId = Number((insertResult as any).insertId);
        if (!Number.isSafeInteger(savedRoomId) || Number(savedRoomId) <= 0) throw new Error('База не вернула идентификатор новой аудитории.');
      } else {
        const [updateResult] = await connection.execute(
          `UPDATE room
           SET building_id = ?, room_number = ?, name = ?, floor_min = ?, floor_max = ?, area = ?, msu_faculty_id = ?, is_unassigned = 0,
               rectorate_managed = ?, comment = ?, updated_at = UNIX_TIMESTAMP(), version = version + 1
           WHERE room_id = ? AND is_deleted = 0 AND version = ?`,
          [buildingId, roomNumber, roomName, floorMin, floorMax, area, facultyId, Number(rectorateManaged), comment, roomId, version]
        );
        if (Number((updateResult as any).affectedRows) !== 1) {
          await connection.rollback();
          return { success: false, conflict: true, message: 'Аудитория уже изменена другим пользователем. Закройте редактор и откройте её снова.' };
        }
      }

      if (roomId != null) {
        await connection.execute('DELETE FROM room_faculty_access WHERE room_id = ?', [roomId]);
      }
      if (accessFacultyIds.length) {
        await connection.query(
          'INSERT INTO room_faculty_access (room_id, msu_faculty_id) VALUES ?',
          [accessFacultyIds.map((id) => [savedRoomId, id])]
        );
      }

      if (primaryCapacityPivotId != null && roomId != null) {
        const [capacityResult] = await connection.execute(
          `
            UPDATE room_capacity_type_pivot
            SET capacity_type_id = ?, seats_number = ?
            WHERE room_capacity_type_pivot_id = ?
              AND room_id = ?
              AND is_primary = 1
              AND is_deleted = 0
          `,
          [capacityTypeId, capacity, primaryCapacityPivotId, roomId]
        );
        if (Number((capacityResult as any).affectedRows) !== 1) {
          throw new Error('Основной тип вместимости изменился. Откройте аудиторию заново.');
        }
      } else {
        await connection.execute(
          `INSERT INTO room_capacity_type_pivot (capacity_type_id, room_id, seats_number, is_deleted, is_primary)
           VALUES (?, ?, ?, 0, 1)`,
          [capacityTypeId, savedRoomId, capacity]
        );
      }

      for (const item of newRoomEquipment) {
        const [equipmentRows] = await connection.execute(
          'SELECT equipment_id FROM equipment WHERE equipment_id = ? AND is_deleted = 0 LIMIT 1',
          [item.equipmentId]
        );
        if ((equipmentRows as any[]).length === 0) throw new Error('Одно из выбранных видов оборудования не найдено.');

        const [statusRows] = await connection.execute(
          'SELECT equipment_status_id FROM equipment_status WHERE equipment_status_id = ? LIMIT 1',
          [item.equipmentStatusId]
        );
        if ((statusRows as any[]).length === 0) throw new Error('Один из выбранных статусов оборудования не найден.');

        await connection.execute(
          `INSERT INTO room_equipment_pivot
             (equipment_id, room_id, quantity, comment, equipment_status_id, is_deleted, is_2020)
           VALUES (?, ?, ?, ?, ?, 0, 0)`,
          [item.equipmentId, savedRoomId, item.quantity, item.comment, item.equipmentStatusId]
        );
      }

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    if (savedRoomId == null) throw new Error('Не удалось определить созданную аудиторию.');
    const room = await loadRoomEditorData(savedRoomId);
    if (!room) throw new Error('Сохранённая аудитория не найдена.');
    return { success: true, room, message: isCreate ? 'Аудитория добавлена.' : 'Аудитория сохранена.' };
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
