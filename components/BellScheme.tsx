'use client';

export interface TimeSlot {
  paraNumId?: number;
  number?: number;
  startTime: string;
  endTime: string;
}

export interface BellSchedule {
  id: number;
  name: string;
  timeSlots: TimeSlot[];
}

// Схемы звонков
export const DEFAULT_BELL_SCHEDULES: BellSchedule[] = [
  {
    id: 1,
    name: 'Стандартная схема',
    timeSlots: [
      { paraNumId: 1, number: 1, startTime: '08:30', endTime: '10:00' },
      { paraNumId: 2, number: 2, startTime: '10:15', endTime: '11:45' },
      { paraNumId: 3, number: 3, startTime: '12:00', endTime: '13:30' },
      { paraNumId: 4, number: 4, startTime: '14:15', endTime: '15:45' },
      { paraNumId: 5, number: 5, startTime: '16:00', endTime: '17:30' },
      { paraNumId: 6, number: 6, startTime: '17:45', endTime: '19:15' }
    ]
  }
];

interface BellSchemeProps {
  selectedSchedule: number | 'free';
  onScheduleChange: (scheduleId: number | 'free') => void;
  schedules?: BellSchedule[];
  className?: string;
}

export default function BellScheme({
  selectedSchedule,
  onScheduleChange,
  schedules = DEFAULT_BELL_SCHEDULES,
  className = ""
}: BellSchemeProps) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <label className="text-sm font-semibold leading-4 text-[#020817]">
        Режим<br />сетки:
      </label>
      <select
        value={selectedSchedule}
        onChange={(e) => onScheduleChange(e.target.value === 'free' ? 'free' : (Number.parseInt(e.target.value, 10) || 1))}
        className="h-[34px] w-[160px] cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-2 text-sm text-[#020817] shadow-sm focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25"
      >
        <option value="free">Свободная сетка</option>
        {schedules.map(schedule => (
          <option key={schedule.id} value={schedule.id}>
            {schedule.name}
          </option>
        ))}
      </select>
    </div>
  );
}

// Утилитарная функция для получения временных слотов по ID схемы
export function getTimeSlotsByScheduleId(scheduleId: number, schedules: BellSchedule[] = DEFAULT_BELL_SCHEDULES): TimeSlot[] {
  const schedule = schedules.find(s => s.id === scheduleId);
  return schedule ? schedule.timeSlots : (schedules[0]?.timeSlots ?? DEFAULT_BELL_SCHEDULES[0].timeSlots);
}
