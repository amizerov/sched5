// Room names and sourceRowCount are taken from the supplied
// "Расписание_1 курс.csv" file. The building was supplied separately by the
// user; capacity is absent in the file and remains unknown.
// Occupancy metrics and lesson details are temporary deterministic demo data.

export const ROOM_OCCUPANCY_SOURCE_FILE = 'Расписание_1 курс.csv'
export const ROOM_OCCUPANCY_BUILDING = 'ГЗ'

export type RoomOccupancyDay = {
  day: string
  utilization: number
}

export type RoomOccupancyRow = {
  room: string
  building: string | null
  capacity: number | null
  department: string | null
  sourceRowCount: number
  lessons: number
  occupiedHours: number
  timeUtilization: number
  avgStudents: number
  capacityUtilization: number | null
  dailyUtilization: RoomOccupancyDay[]
}

export type DemoRoomLesson = {
  date: string
  time: string
  faculty: string
  subject: string
  group: string
  students: number
}

const SOURCE_ROOMS = [
  { room: '1205', sourceRowCount: 16 },
  { room: '1206', sourceRowCount: 17 },
  { room: '1207', sourceRowCount: 17 },
  { room: '1208', sourceRowCount: 1 },
  { room: '1212', sourceRowCount: 7 },
  { room: '1213', sourceRowCount: 8 },
  { room: '1225', sourceRowCount: 13 },
  { room: '1226а', sourceRowCount: 12 },
  { room: '1226б', sourceRowCount: 4 },
  { room: '1402', sourceRowCount: 7 },
  { room: '1403', sourceRowCount: 3 },
  { room: '1408', sourceRowCount: 6 },
  { room: '1413', sourceRowCount: 5 },
  { room: '1414', sourceRowCount: 7 },
  { room: '1415', sourceRowCount: 4 },
  { room: '1503', sourceRowCount: 3 },
  { room: '1604', sourceRowCount: 2 },
  { room: '1610', sourceRowCount: 54 },
  { room: '1624', sourceRowCount: 62 },
  { room: '405', sourceRowCount: 5 },
  { room: '406', sourceRowCount: 4 },
  { room: '407', sourceRowCount: 6 },
  { room: '409', sourceRowCount: 3 },
  { room: '410', sourceRowCount: 2 },
  { room: '416', sourceRowCount: 1 },
  { room: '425', sourceRowCount: 4 },
  { room: '426', sourceRowCount: 2 },
  { room: '429', sourceRowCount: 2 },
  { room: '437', sourceRowCount: 2 },
  { room: '445', sourceRowCount: 3 },
  { room: '446', sourceRowCount: 5 },
  { room: '447', sourceRowCount: 4 },
  { room: '448', sourceRowCount: 2 },
  { room: '449', sourceRowCount: 2 },
  { room: '464', sourceRowCount: 2 },
  { room: '469', sourceRowCount: 1 },
  { room: '473', sourceRowCount: 2 },
  { room: '474', sourceRowCount: 2 },
  { room: 'П3', sourceRowCount: 12 },
  { room: 'Южная физическая аудитория', sourceRowCount: 6 }
] as const

const DAYS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота']

function hashRoom(room: string): number {
  return Array.from(room).reduce((hash, character) => ((hash * 31) + character.charCodeAt(0)) >>> 0, 17)
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value))
}

export const ROOM_OCCUPANCY_ROWS: RoomOccupancyRow[] = SOURCE_ROOMS.map((sourceRoom) => {
  const seed = hashRoom(sourceRoom.room)
  const lessons = clamp(sourceRoom.sourceRowCount + 8 + (seed % 11), 10, 74)
  const timeUtilization = clamp(Math.round(20 + lessons * 0.88 + (seed % 13)), 28, 94)
  const avgStudents = 14 + (seed % 68)

  return {
    room: sourceRoom.room,
    building: ROOM_OCCUPANCY_BUILDING,
    capacity: null,
    department: null,
    sourceRowCount: sourceRoom.sourceRowCount,
    lessons,
    occupiedHours: lessons * 1.5,
    timeUtilization,
    avgStudents,
    capacityUtilization: null,
    dailyUtilization: DAYS.map((day, index) => ({
      day,
      utilization: clamp(timeUtilization + ((seed >> (index % 5)) % 19) - 11 - index * 2, 8, 98)
    }))
  }
})

const DEMO_TIMES = ['09:00–10:35', '10:45–12:20', '12:30–14:05', '15:00–16:35', '16:45–18:20']
const DEMO_SUBJECTS = ['Математический анализ', 'Алгебра', 'Аналитическая геометрия', 'Работа на ЭВМ', 'Элементы теории чисел']
const DEMO_FACULTIES = ['Механико-математический факультет', 'Физический факультет', 'Факультет ВМК']

export function buildDemoRoomLessons(row: RoomOccupancyRow): DemoRoomLesson[] {
  const seed = hashRoom(row.room)
  const lessonCount = 4 + (seed % 3)

  return Array.from({ length: lessonCount }, (_, index) => {
    const day = 7 + ((seed + index * 6) % 82)
    const date = new Date(Date.UTC(2026, 8, day))
    const capacityLimit = row.capacity ?? 84

    return {
      date: date.toISOString().slice(0, 10),
      time: DEMO_TIMES[(seed + index) % DEMO_TIMES.length],
      faculty: DEMO_FACULTIES[(seed + index * 2) % DEMO_FACULTIES.length],
      subject: DEMO_SUBJECTS[(seed + index * 3) % DEMO_SUBJECTS.length],
      group: `${1 + (index % 3)}0${1 + ((seed + index) % 9)}`,
      students: Math.min(capacityLimit, 18 + ((seed + index * 17) % 63))
    }
  }).sort((left, right) => left.date.localeCompare(right.date) || left.time.localeCompare(right.time))
}
