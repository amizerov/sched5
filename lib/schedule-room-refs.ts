import 'server-only'

import type { RowDataPacket } from 'mysql2'
import { sql } from '@/lib/db'
import mysql from '@/lib/mysql'

interface CatalogRoom extends RowDataPacket {
  room_id: number
  room_number: string | null
  room_name: string | null
  building_id: number
  building_name: string
  building_short: string | null
  msu_faculty_id: number | null
}

export async function ensureScheduleRoomRefs(
  transaction: sql.Transaction,
  roomIds: Iterable<number | null | undefined>
): Promise<void> {
  const ids = [...new Set(roomIds)].filter((id): id is number => (
    typeof id === 'number' && Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647
  )).sort((a, b) => a - b)
  if (!ids.length) return

  const existing = await transaction.request()
    .input('ids_xml', sql.NVarChar(sql.MAX), `<rooms>${ids.map((id) => `<id>${id}</id>`).join('')}</rooms>`)
    .query<{ id: number }>(`
      DECLARE @ids XML = CONVERT(XML, @ids_xml);
      SELECT room.id
      FROM @ids.nodes('/rooms/id') AS requested(node)
      INNER JOIN msu_sched.dbo.Room AS room ON room.id = requested.node.value('(text())[1]', 'int')
    `)
  const existingIds = new Set(existing.recordset.map((room) => room.id))
  const missingIds = ids.filter((id) => !existingIds.has(id))
  if (!missingIds.length) return

  const [rooms] = await mysql.query<CatalogRoom[]>(`
    SELECT room.room_id, room.room_number, room.name AS room_name, room.msu_faculty_id,
           building.building_id, building.name AS building_name, building.name_short AS building_short
    FROM room
    INNER JOIN building ON building.building_id = room.building_id
    WHERE room.room_id IN (?) AND room.is_deleted = 0
  `, [missingIds])
  const catalogById = new Map(rooms.map((room) => [Number(room.room_id), room]))

  for (const id of missingIds) {
    const room = catalogById.get(id)
    if (!room) {
      throw new Error(`Аудитория №${id} отсутствует в справочнике. Выберите аудиторию заново.`)
    }

    const number = room.room_number?.trim() || null
    const name = room.room_name?.trim() || number || `Ауд. #${id}`
    const result = await transaction.request()
      .input('id', sql.Int, id)
      .input('room_name', sql.NVarChar(150), name.slice(0, 150))
      .input('room_number', sql.NVarChar(50), number?.slice(0, 50) ?? null)
      .input('catalog_building_id', sql.Int, room.building_id)
      .input('building_name', sql.NVarChar(500), room.building_name.trim())
      .input('building_short', sql.NVarChar(500), room.building_short?.trim() || null)
      .input('faculty_id', sql.Int, room.msu_faculty_id)
      .query<{ id: number }>(`
        SET NOCOUNT ON;

        IF NOT EXISTS (SELECT 1 FROM msu_sched.dbo.Room WITH (UPDLOCK, HOLDLOCK) WHERE id = @id)
        BEGIN
          DECLARE @building_id INT;
          SELECT
            @building_id = COALESCE(MAX(CASE WHEN id = @catalog_building_id THEN id END),
                                   CASE WHEN COUNT(*) = 1 THEN MIN(id) END)
          FROM msu_sched.dbo.Building
          WHERE NULLIF(@building_name, N'') = LTRIM(RTRIM([Name]))
             OR @building_short = LTRIM(RTRIM(ShortName));

          IF @building_id IS NULL RETURN;

          DECLARE @is_identity BIT;
          SELECT @is_identity = is_identity
          FROM msu_sched.sys.columns
          WHERE object_id = OBJECT_ID(N'msu_sched.dbo.Room') AND name = N'id';
          BEGIN TRY
            IF @is_identity = 1 SET IDENTITY_INSERT msu_sched.dbo.Room ON;

            INSERT INTO msu_sched.dbo.Room (id, [Name], [Number], building_id, facultet_id)
            VALUES (@id, @room_name, @room_number, @building_id,
                    (SELECT id FROM msu_sched.dbo.Facultet WHERE id = @faculty_id));

            IF @is_identity = 1 SET IDENTITY_INSERT msu_sched.dbo.Room OFF;
          END TRY
          BEGIN CATCH
            IF @is_identity = 1 SET IDENTITY_INSERT msu_sched.dbo.Room OFF;
            THROW;
          END CATCH;
        END;

        SELECT @id AS id;
      `)
    if (!result.recordset?.length) {
      throw new Error(`Не удалось сопоставить корпус «${room.building_name}» аудитории «${number ?? name}» со справочником расписания.`)
    }
  }
}
