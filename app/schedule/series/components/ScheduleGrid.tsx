'use client';

export interface ScheduleSlot {
  day: number // 0-5 (Пн-Сб)
  slot: number // 0-5 (1-6 пары)
  isSelected: boolean
  auditoriya?: string // Выбранная аудитория для этого слота
  roomId?: number | null
}

export interface TimeSlot {
  startTime: string
  endTime: string
}

interface ScheduleGridProps {
  weekTemplate: ScheduleSlot[][]
  timeSlots: TimeSlot[]
  onToggleSlot: (day: number, slot: number, auditoriya?: string) => void
  onOpenAuditoriumModal: (day: number, slot: number) => void
}

const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const SLOTS = ['1', '2', '3', '4', '5', '6']

export default function ScheduleGrid({
  weekTemplate,
  timeSlots,
  onToggleSlot,
  onOpenAuditoriumModal
}: ScheduleGridProps) {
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
              return (
                <div
                  key={`${dayIndex}-${slotIndex}`}
                  className={`h-[47px] rounded border-2 p-1 transition-colors ${
                    slotData.isSelected
                      ? 'border-[#475569] bg-[#475569] text-white'
                      : 'border-[#e2e8f0] bg-white hover:border-[#cbd5e1] hover:bg-[#f8fafc]'
                  }`}
                >
                  {!slotData.isSelected ? (
                    <button
                      onClick={() => onOpenAuditoriumModal(dayIndex, slotIndex)}
                      className="flex h-full w-full cursor-pointer items-center justify-center text-[#94a3b8] hover:text-[#64748b]"
                    >
                      +
                    </button>
                  ) : (
                    <div className="relative h-full">
                      {/* Кнопка удаления поверх */}
                      <button
                        onClick={() => onToggleSlot(dayIndex, slotIndex)}
                        className="absolute right-0 top-0 z-10 flex h-4 w-4 -translate-y-1 translate-x-1 cursor-pointer items-center justify-center rounded-full bg-red-500 text-xs text-white hover:bg-red-600"
                        style={{ fontSize: '8px', lineHeight: '1' }}
                      >
                        ✕
                      </button>
                      
                      {/* Основная область с названием аудитории */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpenAuditoriumModal(dayIndex, slotIndex)
                        }}
                        className="flex h-full w-full cursor-pointer items-center justify-center rounded border border-[#020817] bg-white text-[#020817] shadow-sm hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]"
                        title={slotData.auditoriya ? `Аудитория: ${slotData.auditoriya}` : 'Выберите аудиторию'}
                      >
                        <span className="truncate px-1 text-xs font-semibold">
                          {slotData.auditoriya || 'Выбрать аудиторию'}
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
