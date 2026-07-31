'use client';

export interface ScheduleSlot {
  id?: number | null
  day: number // 0-5 (Пн-Сб)
  slot: number // 0-5 (1-6 пары)
  isSelected: boolean
  auditoriya?: string // Выбранная аудитория для этого слота
  roomId?: number | null
  startWeek?: number | null
  endWeek?: number | null
  skipWeeks?: number | null
  comment?: string
}

export interface TimeSlot {
  startTime: string
  endTime: string
}

interface ScheduleGridProps {
  weekTemplate: ScheduleSlot[][]
  timeSlots: TimeSlot[]
  teacherBusySlots?: TeacherBusySlot[]
  onToggleSlot: (day: number, slot: number, auditoriya?: string, roomId?: number | null) => void
  onOpenAuditoriumModal: (day: number, slot: number) => void
}

export interface TeacherBusySlot {
  prepodId: number
  day: number
  slot: number
  seriesId: number
  seriesName: string
}

const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const SLOTS = ['1', '2', '3', '4', '5', '6']

function formatWeekPattern(skipWeeks?: number | null): string {
  if (skipWeeks === 1) return 'через нед.'
  if (skipWeeks && skipWeeks > 1) return `+${skipWeeks} нед.`
  return 'кажд. нед.'
}

function formatSlotSummary(slot: ScheduleSlot): string {
  const room = slot.auditoriya ? slot.auditoriya.replace(/^Ауд\.\s*/i, '') : 'ауд.?'
  const startWeek = slot.startWeek ?? 1
  const endWeek = slot.endWeek ?? null
  const weeks = endWeek && endWeek !== startWeek ? `${startWeek}-${endWeek}` : `${startWeek}+`
  return `${room} · ${weeks} · ${formatWeekPattern(slot.skipWeeks)}`
}

export default function ScheduleGrid({
  weekTemplate,
  timeSlots,
  teacherBusySlots = [],
  onToggleSlot,
  onOpenAuditoriumModal
}: ScheduleGridProps) {
  const teacherBusyByCell = new Map<string, TeacherBusySlot[]>()
  for (const busySlot of teacherBusySlots) {
    const key = `${busySlot.day}:${busySlot.slot}`
    const current = teacherBusyByCell.get(key) ?? []
    current.push(busySlot)
    teacherBusyByCell.set(key, current)
  }

  return (
    <div className="overflow-x-auto">
      <div className="min-w-full">
        {/* Заголовок таблицы */}
        <div className="mb-2 grid grid-cols-[150px_repeat(6,minmax(0,1fr))] gap-1">
          <div className="py-1 text-center text-sm font-semibold text-[#020817]">
            Пара / Время
          </div>
          {DAYS.map((day) => (
            <div key={day} className="py-1 text-center text-sm font-semibold text-[#020817]">
              {day}
            </div>
          ))}
        </div>

        {/* Строки с парами */}
        {SLOTS.map((slot, slotIndex) => (
          <div key={slotIndex} className="mb-1 grid grid-cols-[150px_repeat(6,minmax(0,1fr))] gap-1">
            <div className="rounded bg-[#f8fafc] py-1.5 text-center text-sm font-semibold text-[#020817]">
              <div>{slot} пара</div>
              <div className="text-xs font-normal text-[#475569]">
                {timeSlots[slotIndex].startTime}-{timeSlots[slotIndex].endTime}
              </div>
            </div>
            {DAYS.map((day, dayIndex) => {
              const slotData = weekTemplate[dayIndex][slotIndex]
              const teacherBusy = teacherBusyByCell.get(`${dayIndex}:${slotIndex}`) ?? []
              const busyTitle = teacherBusy.length > 0
                ? `Преподаватель занят: ${Array.from(new Set(teacherBusy.map((item) => item.seriesName || `Серия #${item.seriesId}`))).join(', ')}`
                : undefined
              return (
                <div
                  key={`${dayIndex}-${slotIndex}`}
                  title={busyTitle}
                  className={`h-[47px] rounded-md border p-1 transition-colors ${
                    teacherBusy.length > 0
                      ? 'border-[#f3a6a6] bg-[#fff1f1] shadow-[0_1px_2px_rgba(180,35,24,0.08)] hover:border-[#e98b8b] hover:bg-[#ffe8e8]'
                      : slotData.isSelected
                        ? 'border-[#94a3b8] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'border-[#e2e8f0] bg-white hover:border-[#cbd5e1] hover:bg-[#f8fafc]'
                  }`}
                >
                  {!slotData.isSelected ? (
                    <button
                      type="button"
                      onClick={() => onOpenAuditoriumModal(dayIndex, slotIndex)}
                      className={`flex h-full w-full cursor-pointer items-center justify-center ${
                        teacherBusy.length > 0
                          ? 'text-[11px] font-semibold text-[#b42318]'
                          : 'text-[#94a3b8] hover:text-[#64748b]'
                      }`}
                      aria-label={busyTitle ?? `Добавить размещение: ${day}, ${slot} пара`}
                    >
                      {teacherBusy.length > 0 ? 'препод занят' : '+'}
                    </button>
                  ) : (
                    <div className="relative h-full">
                      {/* Кнопка удаления поверх */}
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation()
                          onToggleSlot(dayIndex, slotIndex)
                        }}
                        className="absolute right-0.5 top-0 z-10 flex h-4 w-4 cursor-pointer items-center justify-center rounded text-[14px] font-normal leading-none text-[#94a3b8] transition-colors hover:bg-[#f1f5f9] hover:text-[#475569] focus:outline-none focus:ring-1 focus:ring-[#94a3b8]"
                        aria-label="Удалить размещение"
                        title="Удалить размещение"
                      >
                        ×
                      </button>
                      
                      {/* Основная область с названием аудитории */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpenAuditoriumModal(dayIndex, slotIndex)
                        }}
                        className={`flex h-full w-full cursor-pointer items-center justify-center rounded-[3px] bg-transparent px-1 pr-4 hover:bg-[#f8fafc] focus:outline-none focus:ring-1 focus:ring-[#3b82b6] ${
                          teacherBusy.length > 0 ? 'text-[#b42318]' : 'text-[#020817]'
                        }`}
                        title={busyTitle ?? formatSlotSummary(slotData)}
                      >
                        <span className="line-clamp-2 text-center text-[11px] font-semibold leading-3">
                          {formatSlotSummary(slotData)}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
