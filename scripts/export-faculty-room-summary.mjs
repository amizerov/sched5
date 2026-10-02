import fs from 'node:fs/promises'
import path from 'node:path'
import mysql from 'mysql2/promise'

const outputDir = path.resolve('reports')
const publicOutputDir = path.resolve('public', 'report', 'data')
const reportDate = new Date().toISOString().slice(0, 10)

const connection = await mysql.createConnection({
  host: process.env.MYSQL_HOST || 'localhost',
  port: Number(process.env.MYSQL_PORT ?? 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || 'mysql',
  database: process.env.MYSQL_DATABASE || 'lk',
  charset: 'utf8mb4',
})

const [rooms] = await connection.query(`
  SELECT
    r.msu_faculty_id AS faculty_id,
    CASE
      WHEN r.msu_faculty_id IS NULL THEN 'Без привязки к факультету'
      WHEN mf.msu_faculty_id IS NULL THEN CONCAT('Неактивный или отсутствующий факультет (ID ', r.msu_faculty_id, ')')
      ELSE mf.name
    END AS faculty_name,
    c.name AS campus_name,
    b.name AS building_name,
    b.address AS building_address,
    r.room_id,
    r.room_number,
    r.name AS room_name,
    primary_capacity.seats_number,
    r.area
  FROM room AS r
  INNER JOIN building AS b
    ON b.building_id = r.building_id
   AND b.is_deleted = 0
  LEFT JOIN campus AS c
    ON c.campus_id = b.campus_id
  LEFT JOIN msu_faculty AS mf
    ON mf.msu_faculty_id = r.msu_faculty_id
   AND COALESCE(mf.is_deleted, 0) = 0
  LEFT JOIN (
    SELECT room_id, MAX(seats_number) AS seats_number
    FROM room_capacity_type_pivot
    WHERE is_deleted = 0
      AND is_primary = 1
    GROUP BY room_id
  ) AS primary_capacity
    ON primary_capacity.room_id = r.room_id
  WHERE r.is_deleted = 0
  ORDER BY
    CASE WHEN r.msu_faculty_id IS NULL THEN 1 ELSE 0 END,
    r.msu_faculty_id,
    faculty_name,
    campus_name,
    building_name,
    r.room_number,
    r.room_id
`)

await connection.end()

const summaries = new Map()

for (const room of rooms) {
  const key = room.faculty_id == null ? 'unassigned' : String(room.faculty_id)
  const summary = summaries.get(key) ?? {
    faculty_id: room.faculty_id,
    faculty_name: room.faculty_name,
    room_count: 0,
    rooms_with_seats: 0,
    total_seats: 0,
    rooms_with_area: 0,
    total_area: 0,
  }

  summary.room_count += 1
  if (room.seats_number != null) {
    summary.rooms_with_seats += 1
    summary.total_seats += Number(room.seats_number)
  }
  if (room.area != null) {
    summary.rooms_with_area += 1
    summary.total_area += Number(room.area)
  }

  summaries.set(key, summary)
}

const facultySummaries = [...summaries.values()].filter((item) => item.faculty_id != null)
const unassignedSummary = summaries.get('unassigned')
const roomsWithoutSeats = rooms.filter((room) => room.faculty_id != null && room.seats_number == null)
const unassignedRooms = rooms.filter((room) => room.faculty_id == null)

const total = facultySummaries.reduce(
  (acc, item) => ({
    room_count: acc.room_count + item.room_count,
    rooms_with_seats: acc.rooms_with_seats + item.rooms_with_seats,
    total_seats: acc.total_seats + item.total_seats,
    rooms_with_area: acc.rooms_with_area + item.rooms_with_area,
    total_area: acc.total_area + item.total_area,
  }),
  { room_count: 0, rooms_with_seats: 0, total_seats: 0, rooms_with_area: 0, total_area: 0 },
)

const csvCell = (value) => {
  if (value == null) return ''
  const text = String(value).replace(/\r?\n/g, ' ').trim()
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

const decimal = (value) => Number(value).toFixed(2).replace('.', ',')
const csv = (headers, rows) =>
  `\uFEFF${headers.join(';')}\r\n${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`

const detailRows = rooms.map((room) => [
  room.faculty_id,
  room.faculty_name,
  room.campus_name,
  room.building_name,
  room.building_address,
  room.room_id,
  room.room_number,
  room.room_name,
  room.seats_number,
  room.area == null ? '' : decimal(room.area),
])

const summaryRows = facultySummaries.map((item) => [
  item.faculty_id,
  item.faculty_name,
  item.room_count,
  item.rooms_with_seats,
  item.room_count - item.rooms_with_seats,
  item.total_seats,
  item.rooms_with_area,
  item.room_count - item.rooms_with_area,
  decimal(item.total_area),
])

summaryRows.push([
  '',
  'ИТОГО ПО ВСЕМ ФАКУЛЬТЕТАМ',
  total.room_count,
  total.rooms_with_seats,
  total.room_count - total.rooms_with_seats,
  total.total_seats,
  total.rooms_with_area,
  total.room_count - total.rooms_with_area,
  decimal(total.total_area),
])

if (unassignedSummary) {
  summaryRows.push([
    '',
    'БЕЗ ПРИВЯЗКИ К ФАКУЛЬТЕТУ (НЕ ВКЛЮЧЕНО В ИТОГ)',
    unassignedSummary.room_count,
    unassignedSummary.rooms_with_seats,
    unassignedSummary.room_count - unassignedSummary.rooms_with_seats,
    unassignedSummary.total_seats,
    unassignedSummary.rooms_with_area,
    unassignedSummary.room_count - unassignedSummary.rooms_with_area,
    decimal(unassignedSummary.total_area),
  ])
}

const detailsFile = `faculty_rooms_${reportDate}.csv`
const summaryFile = `faculty_room_summary_${reportDate}.csv`
const notesFile = `faculty_room_summary_${reportDate}.md`
const detailsCsv = csv(
  ['ID факультета', 'Факультет', 'Кампус', 'Корпус', 'Адрес', 'ID аудитории', 'Номер', 'Название', 'Число мест', 'Площадь, м²'],
  detailRows,
)
const summaryCsv = csv(
  ['ID факультета', 'Факультет', 'Аудиторий', 'С числом мест', 'Без числа мест', 'Всего мест', 'С площадью', 'Без площади', 'Общая площадь, м²'],
  summaryRows,
)

await fs.mkdir(outputDir, { recursive: true })
await fs.mkdir(publicOutputDir, { recursive: true })
await fs.writeFile(path.join(outputDir, detailsFile), detailsCsv)
await fs.writeFile(path.join(outputDir, summaryFile), summaryCsv)
await fs.writeFile(path.join(publicOutputDir, detailsFile), detailsCsv)
await fs.writeFile(path.join(publicOutputDir, summaryFile), summaryCsv)

const notes = `# Сводка по аудиторному фонду на ${reportDate}

- В итог по факультетам включены активные аудитории в активных корпусах, привязанные к факультету.
- Число мест взято из активной основной вместимости аудитории.
- Общая площадь рассчитана по заполненным значениям; пропущенные площади не заменялись нулями.
- Аудитории без факультета показаны в детализации и отдельной диагностической строкой, но не включены в итог по факультетам.

## Общий итог по факультетам

| Показатель | Значение |
|---|---:|
| Аудиторий | ${total.room_count} |
| Общее число мест | ${total.total_seats} |
| Аудиторий без числа мест | ${total.room_count - total.rooms_with_seats} |
| Общая известная площадь, м² | ${decimal(total.total_area)} |
| Аудиторий без площади | ${total.room_count - total.rooms_with_area} |

## Что проверить

${roomsWithoutSeats.length === 0
  ? '- У всех аудиторий факультетов заполнено число мест.'
  : roomsWithoutSeats.map((room) => `- Нет числа мест: ${room.faculty_name}, ${room.building_name}, аудитория ${room.room_number || room.room_name || room.room_id} (room_id=${room.room_id}).`).join('\n')}
${unassignedRooms.length === 0
  ? '- Все аудитории привязаны к факультетам.'
  : unassignedRooms.map((room) => `- Не привязана к факультету: ${room.building_name}, аудитория ${room.room_number || room.room_name || room.room_id}, ${room.seats_number ?? 'число мест не указано'} мест, ${room.area == null ? 'площадь не указана' : `${decimal(room.area)} м²`} (room_id=${room.room_id}).`).join('\n')}

Готовые книги Excel:

- \`${detailsFile.replace('.csv', '.xlsx')}\` — поаудиторная детализация, отсортированная по ID факультета;
- \`${summaryFile.replace('.csv', '.xlsx')}\` — итоги по каждому факультету и общий итог.

В книгах закреплена строка заголовков, включены фильтры, а номера аудиторий
хранятся как текст и не преобразуются Excel в даты. CSV-файлы с теми же
именами сохранены рядом как исходные данные.
`

await fs.writeFile(path.join(outputDir, notesFile), notes, 'utf8')

console.log(JSON.stringify({
  detailsFile,
  summaryFile,
  notesFile,
  facultyCount: facultySummaries.length,
  total,
  unassigned: unassignedSummary ?? null,
}, null, 2))
