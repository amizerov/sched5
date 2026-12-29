import 'server-only'

import type { RowDataPacket } from 'mysql2'
import { sql } from '@/lib/db'
import mysql from '@/lib/mysql'

interface CatalogRoom extends RowDataPacket {
  room_id: number
  room_number: string | null
  room_name: string | null
  building_id: number
  name: string | null
  name_short: string | null
  address: string | null
  campus_name: string | null
  sched5_created?: number
  msu_faculty_id: number | null
}

async function ensureCatalogBuilding(transaction: sql.Transaction, room: CatalogRoom): Promise<number> {
  const name = room.name?.trim()
  const shortName = room.name_short?.trim()
  const campusName = room.campus_name?.trim()
  if (!name || !shortName || !campusName) {
    throw new Error('В аудиторном фонде у корпуса должны быть указаны название, сокращение и кампус.')
  }

  const result = await transaction.request()
    .input('catalog_building_id', sql.Int, room.building_id)
    .input('building_name', sql.NVarChar(150), name)
    .input('building_short', sql.NVarChar(50), shortName)
    .input('address', sql.NVarChar(500), room.address?.trim() ?? '')
    .input('campus_name', sql.NVarChar(200), campusName)
    .query<{ id: number }>(`
      SET NOCOUNT ON;
      DECLARE @building_id INT;
      SELECT @building_id = id
      FROM msu_sched.dbo.Building WITH (UPDLOCK, HOLDLOCK)
      WHERE audfond_building_id = @catalog_building_id;

      IF @building_id IS NULL
      BEGIN
        DECLARE @campus_id INT, @campus_count INT;
        SELECT @campus_id = MIN(id), @campus_count = COUNT(*)
        FROM msu_sched.dbo.Campus WITH (UPDLOCK, HOLDLOCK)
        WHERE LTRIM(RTRIM([Name])) = @campus_name;

        IF @campus_count > 1 RETURN;
        IF @campus_id IS NULL
        BEGIN
          INSERT INTO msu_sched.dbo.Campus ([Name]) VALUES (@campus_name);
          SET @campus_id = CONVERT(INT, SCOPE_IDENTITY());
        END;

        INSERT INTO msu_sched.dbo.Building ([Name], ShortName, campus_id, [address], audfond_building_id)
        VALUES (@building_name, @building_short, @campus_id, @address, @catalog_building_id);
        SET @building_id = CONVERT(INT, SCOPE_IDENTITY());
      END;

      SELECT @building_id AS id;
    `)
  const buildingId = result.recordset?.[0]?.id
  if (!buildingId) {
    throw new Error(`У корпуса «${name}» неоднозначный кампус «${campusName}» в справочнике расписания.`)
  }
  return buildingId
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

  // Read building.* so legacy room assignments still work with the old catalog schema.
  const [rooms] = await mysql.query<CatalogRoom[]>(`
    SELECT room.room_id, room.room_number, room.name AS room_name, room.msu_faculty_id,
           building.*, campus.name AS campus_name
    FROM room
    INNER JOIN building ON building.building_id = room.building_id
    LEFT JOIN campus ON campus.campus_id = building.campus_id
    WHERE room.room_id IN (?) AND room.is_deleted = 0
  `, [missingIds])
  const catalogById = new Map(rooms.map((room) => [Number(room.room_id), room]))
  const buildingIds = new Map<number, number>()

  for (const room of rooms.filter((row) => Number(row.sched5_created) === 1).sort((a, b) => a.building_id - b.building_id)) {
    if (!buildingIds.has(room.building_id)) {
      buildingIds.set(room.building_id, await ensureCatalogBuilding(transaction, room))
    }
  }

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
      .input('building_id', sql.Int, buildingIds.get(room.building_id) ?? null)
      .input('building_name', sql.NVarChar(500), room.name?.trim() ?? null)
      .input('building_short', sql.NVarChar(500), room.name_short?.trim() || null)
      .input('faculty_id', sql.Int, room.msu_faculty_id)
      .query<{ id: number }>(`
        SET NOCOUNT ON;

        IF NOT EXISTS (SELECT 1 FROM msu_sched.dbo.Room WITH (UPDLOCK, HOLDLOCK) WHERE id = @id)
        BEGIN
          IF @building_id IS NULL
          BEGIN
            DECLARE @resolve_building NVARCHAR(MAX) = N'
              SELECT @resolved = COALESCE(MAX(CASE WHEN id = @catalog_id THEN id END),
                                         CASE WHEN COUNT(*) = 1 THEN MIN(id) END)
              FROM msu_sched.dbo.Building
              WHERE (NULLIF(@name, N'''') = LTRIM(RTRIM([Name]))
                     OR @short_name = LTRIM(RTRIM(ShortName)))';
            IF COL_LENGTH(N'msu_sched.dbo.Building', N'audfond_building_id') IS NOT NULL
              SET @resolve_building += N' AND audfond_building_id IS NULL';
            EXEC sys.sp_executesql @resolve_building,
              N'@catalog_id INT, @name NVARCHAR(500), @short_name NVARCHAR(500), @resolved INT OUTPUT',
              @catalog_id = @catalog_building_id, @name = @building_name,
              @short_name = @building_short, @resolved = @building_id OUTPUT;
          END;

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
      throw new Error(`Не удалось сопоставить корпус «${room.name ?? room.building_id}» аудитории «${number ?? name}» со справочником расписания.`)
    }
  }
}
