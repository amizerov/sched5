'use client';

export interface TimeSlot {
  startTime: string;
  endTime: string;
}

export interface BellSchedule {
  id: number;
  name: string;
  timeSlots: TimeSlot[];
}

// Схемы звонков
const BELL_SCHEDULES: BellSchedule[] = [
  {
    id: 1,
    name: 'Стандартная схема',
    timeSlots: [
      { startTime: '08:30', endTime: '10:00' },
      { startTime: '10:15', endTime: '11:45' },
      { startTime: '12:00', endTime: '13:30' },
      { startTime: '14:15', endTime: '15:45' },
      { startTime: '16:00', endTime: '17:30' },
      { startTime: '17:45', endTime: '19:15' }
    ]
  }
];

interface BellSchemeProps {
  selectedSchedule: number;
  onScheduleChange: (scheduleId: number) => void;
  className?: string;
}

export default function BellScheme({
  selectedSchedule,
  onScheduleChange,
  className = ""
}: BellSchemeProps) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <label className="text-sm font-semibold leading-4 text-[#020817]">
        Схема<br />звонков:
      </label>
      <select
        value={selectedSchedule}
        onChange={(e) => onScheduleChange(Number.parseInt(e.target.value, 10) || 1)}
        className="h-[34px] w-[160px] cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-2 text-sm text-[#020817] shadow-sm focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25"
      >
        {BELL_SCHEDULES.map(schedule => (
          <option key={schedule.id} value={schedule.id}>
            {schedule.name}
          </option>
        ))}
      </select>
    </div>
  );
}

// Утилитарная функция для получения временных слотов по ID схемы
export function getTimeSlotsByScheduleId(scheduleId: number): TimeSlot[] {
  const schedule = BELL_SCHEDULES.find(s => s.id === scheduleId);
  return schedule ? schedule.timeSlots : BELL_SCHEDULES[0].timeSlots;
}
