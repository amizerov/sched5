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
        <div className="grid grid-cols-7 gap-1 mb-2">
          <div className="text-center font-medium text-gray-700 py-1 text-sm">
            Пара / Время
          </div>
          {DAYS.map((day) => (
            <div key={day} className="text-center font-medium text-gray-700 py-1 text-sm">
              {day}
            </div>
          ))}
        </div>

        {/* Строки с парами */}
        {SLOTS.map((slot, slotIndex) => (
          <div key={slotIndex} className="grid grid-cols-7 gap-1 mb-1">
            <div className="text-center py-1.5 bg-gray-50 font-medium text-gray-700 rounded text-sm">
              <div>{slot} пара</div>
              <div className="text-xs text-gray-500">
                {timeSlots[slotIndex].startTime}-{timeSlots[slotIndex].endTime}
              </div>
            </div>
            {DAYS.map((day, dayIndex) => {
              const slotData = weekTemplate[dayIndex][slotIndex]
              return (
                <div
                  key={`${dayIndex}-${slotIndex}`}
                  className={`h-12 rounded border-2 transition-colors p-1 ${
                    slotData.isSelected
                      ? 'bg-gray-500 border-gray-600 text-white'
                      : 'bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {!slotData.isSelected ? (
                    <button
                      onClick={() => onOpenAuditoriumModal(dayIndex, slotIndex)}
                      className="w-full h-full flex items-center justify-center text-gray-400 hover:text-gray-500 cursor-pointer"
                    >
                      +
                    </button>
                  ) : (
                    <div className="h-full relative">
                      {/* Кнопка удаления поверх */}
                      <button
                        onClick={() => onToggleSlot(dayIndex, slotIndex)}
                        className="absolute top-0 right-0 w-4 h-4 bg-red-500 hover:bg-red-600 text-white rounded-full text-xs flex items-center justify-center cursor-pointer z-10 transform translate-x-1 -translate-y-1"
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
                        className="w-full h-full flex items-center justify-center bg-white text-gray-800 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer rounded border shadow-sm"
                        title={slotData.auditoriya ? `Аудитория: ${slotData.auditoriya}` : 'Выберите аудиторию'}
                      >
                        <span className="text-xs font-medium truncate px-1">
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