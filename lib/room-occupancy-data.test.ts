import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { selectMaximumCapacity, selectMinimumCapacity } from './room-occupancy-capacity-range.ts'

test('capacity limits reset the opposite limit when the selected range conflicts', () => {
  assert.deepEqual(selectMaximumCapacity(100, 30), {
    minimumCapacity: 0,
    maximumCapacity: 30
  })
  assert.deepEqual(selectMinimumCapacity(100, 30), {
    minimumCapacity: 100,
    maximumCapacity: 0
  })
})

test('capacity limits preserve compatible and equal boundaries', () => {
  assert.deepEqual(selectMaximumCapacity(30, 30), {
    minimumCapacity: 30,
    maximumCapacity: 30
  })
  assert.deepEqual(selectMinimumCapacity(50, 100), {
    minimumCapacity: 50,
    maximumCapacity: 100
  })
})

test('bell schemes only provide grid guides and do not filter pool lessons', async () => {
  const [query, page, actions, globals] = await Promise.all([
    readFile(new URL('../sql/fetch_room_occupancy.sql', import.meta.url), 'utf8'),
    readFile(new URL('../app/reports/room-occupancy/page.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/reports/room-occupancy/actions.ts', import.meta.url), 'utf8'),
    readFile(new URL('../app/globals.css', import.meta.url), 'utf8')
  ])

  assert.match(query, /FROM msu_sched\.dbo\.BellSchema AS schema_item/)
  assert.match(query, /LEFT JOIN msu_sched\.dbo\.x_BellSchema_ParaNum AS schema_slot/)
  assert.match(query, /LEFT JOIN msu_sched\.dbo\.ParaNum AS para/)
  assert.match(query, /schema_item\.\[Name\] AS \[name\]/)
  assert.match(query, /para\.\[Number\] AS para_number/)
  assert.match(query, /load_item\.kurs AS course/)
  assert.match(page, /value=\{schema\.id\}>\{schema\.name\}<\/option>/)
  assert.doesNotMatch(page, /schema\.name} · #\{schema\.id}/)
  assert.match(page, /scheduleBoardTimeGeometry\(block, timeline\)/)
  assert.match(page, /const poolLessons = useMemo/)
  assert.doesNotMatch(page, /lesson\.bellSchemaId === bellSchemaId/)
  assert.match(page, /onChange=\{\(event\) => setBellSchemaId\(Number\(event\.target\.value\)\)\}/)
  assert.match(actions, /import mysql from '@\/lib\/mysql'/)
  assert.match(actions, /FROM building AS b/)
  assert.match(actions, /LEFT JOIN campus AS c/)
  assert.match(page, /buildingLabel\(buildingsById\.get/)
  assert.doesNotMatch(page, /<h2[^>]*>Загруженность аудиторий/)
  assert.doesNotMatch(page, /загрузок: \$\{activePool\.loadsCount/)
  assert.match(page, /xl:grid-cols-\[max-content_max-content_max-content_max-content_max-content_max-content_minmax\(136px,1fr\)\]/)
  assert.doesNotMatch(page, />Пул загрузки/)
  assert.doesNotMatch(page, /poolLabel\(/)
  assert.match(query, /WHERE pool\.status = 1/)
  assert.doesNotMatch(query, /@load_pool_id/)
  assert.match(actions, /export async function loadRoomOccupancyData\(\)/)
  assert.match(page, /\[field-sizing:content\]/)
  assert.match(page, />Кампус/)
  assert.match(page, /const campusLessons = useMemo/)
  assert.match(page, />Мин\. мест/)
  assert.match(page, />Макс\. мест/)
  assert.match(page, /column\.capacity >= minimumCapacity && \(maximumCapacity === 0 \|\| column\.capacity <= maximumCapacity\)/)
  assert.doesNotMatch(page, /От 30 мест|До 30 мест/)
  assert.match(page, /\[writing-mode:vertical-rl\] rotate-180/)
  assert.doesNotMatch(page, /left-\[120px\]/)
  assert.match(page, /\$\{lesson\.course\} курс/)
  assert.match(page, /clipPath: 'polygon\(0 0, 100% 0, 0 100%\)'/)
  assert.match(page, /clipPath: 'polygon\(100% 0, 100% 100%, 0 100%\)'/)
  assert.match(page, /linear-gradient\(to bottom right/)
  assert.doesNotMatch(page, />Верхняя<\/span>/)
  assert.doesNotMatch(page, />Нижняя<\/span>/)
  assert.match(page, /pageClassName="room-occupancy-page"/)
  assert.match(page, /className=\{`min-h-0 flex-1 overflow-auto \$\{isGridDragging \? 'cursor-grabbing select-none' : 'cursor-grab'\}`\}/)
  assert.match(page, /Math\.hypot\(deltaX, deltaY\) < 6/)
  assert.match(page, /onPointerDown=\{handleGridPointerDown\}/)
  assert.match(page, /onPointerMove=\{handleGridPointerMove\}/)
  assert.match(page, /onPointerLeave=\{cancelPendingGridDrag\}/)
  assert.match(page, /onClickCapture=\{suppressClickAfterGridDrag\}/)
  assert.match(page, /onDoubleClickCapture=\{suppressClickAfterGridDrag\}/)
  assert.doesNotMatch(page, /max-h-\[calc\(100vh-/)
  assert.match(globals, /\.room-occupancy-page \{[\s\S]*?height: 100dvh;[\s\S]*?overflow: hidden;/)
  assert.match(page, /left-\[56px\][^\n]*w-\[100px\] min-w-\[100px\]/)
  assert.match(page, /absolute left-2 top-1[^>]*>\{slot\.startTime\}/)
  assert.match(page, /flex h-full items-center justify-center[^>]*>\{slot\.pairNo\} пара/)
  assert.match(page, /absolute bottom-1 left-2[^>]*>\{slot\.endTime\}/)
  assert.match(page, /report\.requestFullscreen\(\)/)
  assert.match(page, /document\.exitFullscreen\(\)/)
  assert.match(page, /document\.addEventListener\('fullscreenchange'/)
  assert.match(page, /import \{ createPortal \} from 'react-dom'/)
  assert.match(page, /setDialogPortalTarget\(reportIsFullscreen && reportRef\.current \? reportRef\.current : document\.body\)/)
  assert.match(page, /createPortal\([\s\S]*?<LessonEditorDialog[\s\S]*?dialogPortalTarget/)
  assert.match(globals, /\.room-occupancy-report:fullscreen/)
})

test('room occupancy grid provides lesson create and edit actions', async () => {
  const [page, actions, editor, bindingEditor, query, bindingMigration] = await Promise.all([
    readFile(new URL('../app/reports/room-occupancy/page.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/reports/room-occupancy/actions.ts', import.meta.url), 'utf8'),
    readFile(new URL('../app/reports/room-occupancy/LessonEditorDialog.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/reports/room-occupancy/RoomBindingDialog.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../sql/fetch_room_occupancy.sql', import.meta.url), 'utf8'),
    readFile(new URL('../sql/update_room_occupancy_room_bindings.sql', import.meta.url), 'utf8')
  ])

  assert.match(page, /Создать занятие:/)
  assert.match(page, /onDoubleClick=\{\(\) => setEditorTarget\(\{ lesson: null/)
  assert.match(page, /onDoubleClick=\{\(\) => setEditorTarget\(\{ lesson: regularLesson/)
  assert.match(page, /onDoubleClick=\{\(\) => setEditorTarget\(\{ lesson: upperLesson/)
  assert.match(page, /onDoubleClick=\{\(\) => setEditorTarget\(\{ lesson: lowerLesson/)
  assert.doesNotMatch(page, /onClick=\{\(\) => setEditorTarget/)
  assert.match(page, /const loadsById = useMemo/)
  assert.match(page, /text-sm font-extrabold leading-4">\{regularFaculty\}/)
  assert.match(page, /text-\[11px\] font-extrabold leading-3\.5">\{upperFaculty\}/)
  assert.match(page, /text-\[11px\] font-extrabold leading-3\.5">\{lowerFaculty\}/)
  assert.doesNotMatch(page, /regularLesson\.groupsText/)
  assert.match(page, /<LessonEditorDialog/)
  assert.match(page, /column\.roomId == null && column\.sourceRoomText/)
  assert.match(page, /setBindingTarget\(column\)/)
  assert.match(page, /<RoomBindingDialog/)
  assert.match(page, /setMaximumCapacity\(0\)/)
  assert.match(bindingEditor, /Сопоставление аудитории/)
  assert.match(bindingEditor, /Исходное обозначение:/)
  assert.match(bindingEditor, /Кампус/)
  assert.match(bindingEditor, /Здание/)
  assert.match(bindingEditor, /Аудитория/)
  assert.match(bindingEditor, /saveRoomOccupancyRoomBinding/)
  assert.match(bindingEditor, /Всё равно связать/)
  assert.doesNotMatch(editor, /Место и время/)
  assert.match(editor, />Аудитория/)
  assert.match(editor, />Кампус/)
  assert.match(editor, />Корпус/)
  assert.match(editor, /availableEditorRooms/)
  assert.match(editor, />Факультет/)
  assert.match(editor, />Курс/)
  assert.match(editor, />Уровень/)
  assert.doesNotMatch(editor, />Семестр/)
  assert.match(editor, /loadCourseKey/)
  assert.match(editor, /loadKindKey/)
  assert.match(editor, /load\.loadKind\.trim\(\) \|\| 'Не указан'/)
  assert.doesNotMatch(editor, />Факультет и курс/)
  assert.match(editor, />День недели/)
  assert.match(editor, />Начало/)
  assert.match(editor, />Окончание/)
  assert.match(editor, /grid-cols-\[minmax\(0,1fr\)_132px_132px\]/)
  assert.match(editor, /loadRoomOccupancyLessonGroups/)
  assert.match(editor, /data-group-chip-list/)
  assert.match(editor, /Добавление группы/)
  assert.match(editor, /aria-label="Добавить группу"/)
  assert.match(editor, /roomOccupancyAddGroupDialog/)
  assert.match(editor, /Удалить группу \$\{group\.name\}/)
  assert.doesNotMatch(editor, /newGroupStudentsCount/)
  assert.doesNotMatch(editor, /Численность новой группы/)
  assert.doesNotMatch(editor, /placeholder="Студентов"/)
  assert.doesNotMatch(editor, /updateGroup/)
  assert.match(editor, /saveRoomOccupancyLesson/)
  assert.match(editor, /import Alert from '@\/components\/Alert'/)
  assert.match(editor, /title="Удалить занятие\?"/)
  assert.match(editor, /title="Обнаружено пересечение"/)
  assert.doesNotMatch(editor, /window\.confirm/)
  assert.match(editor, /useWindowChrome/)
  assert.match(editor, /roomOccupancyLessonEditorDialog/)
  assert.match(editor, /onMouseDown=\{handleHeaderMouseDown\}/)
  assert.match(editor, /<ResizeHandles onResizeMouseDown=\{handleResizeMouseDown\}/)
  assert.doesNotMatch(editor, /cursor-move/)
  assert.match(actions, /permission: 'schedule\.edit'/)
  assert.match(actions, /export async function saveRoomOccupancyRoomBinding/)
  assert.match(actions, /UPDATE lesson[\s\S]*?room_id = @room_id[\s\S]*?room_capacity = @room_capacity[\s\S]*?building_id = @building_id/)
  assert.match(actions, /INSERT INTO dbo\.RoomOccupancyRoomBinding/)
  assert.match(actions, /После сопоставления найдено пересечений/)
  assert.match(actions, /INSERT INTO dbo\.Lessons/)
  assert.match(actions, /UPDATE dbo\.Lessons/)
  assert.match(actions, /lesson: savedLesson/)
  assert.match(actions, /lesson: null, message: 'Занятие удалено\.'/)
  assert.match(actions, /DELETE lesson/)
  assert.match(actions, /DELETE FROM dbo\.LessonGroups/)
  assert.match(actions, /conflict_count/)
  assert.match(query, /FROM dbo\.Loads AS load_item[\s\S]*WHERE load_item\.load_pool_id = @effective_load_pool_id/)
  assert.match(query, /OBJECT_ID\(N'dbo\.RoomOccupancyRoomBinding'/)
  assert.match(query, /binding\.source_room_key/)
  assert.match(bindingMigration, /CREATE TABLE dbo\.RoomOccupancyRoomBinding/)
  assert.match(bindingMigration, /CREATE UNIQUE INDEX UX_RoomOccupancyRoomBinding_source_room_key/)
  assert.match(page, /setData\(\(current\) =>/)
  assert.match(page, /current\.lessons\.map/)
  assert.match(page, /current\.lessons\.filter/)
  const savedHandler = page.match(/const handleSaved[\s\S]*?\n  }, \[\]\)/)?.[0] ?? ''
  assert.match(savedHandler, /setData/)
  assert.doesNotMatch(savedHandler, /refresh\(/)
})
