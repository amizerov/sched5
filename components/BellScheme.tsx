'use client';

export interface TimeSlot {
  startTime: string;
  endTime: string;
}

export interface BellSchedule {
  id: string;
  name: string;
  timeSlots: TimeSlot[];
}

// Схемы звонков
const BELL_SCHEDULES: BellSchedule[] = [
  {
    id: 'standard',
    name: 'Стандартная схема',
    timeSlots: [
      { startTime: '08:30', endTime: '10:00' },
      { startTime: '10:15', endTime: '11:45' },
      { startTime: '12:00', endTime: '13:30' },
      { startTime: '14:15', endTime: '15:45' },
      { startTime: '16:00', endTime: '17:30' },
      { startTime: '17:45', endTime: '19:15' }
    ]
  },
  {
    id: 'early',
    name: 'Ранняя схема',
    timeSlots: [
      { startTime: '08:00', endTime: '09:30' },
      { startTime: '09:45', endTime: '11:15' },
      { startTime: '11:30', endTime: '13:00' },
      { startTime: '13:45', endTime: '15:15' },
      { startTime: '15:30', endTime: '17:00' },
      { startTime: '17:15', endTime: '18:45' }
    ]
  },
  {
    id: 'evening',
    name: 'Вечерняя схема',
    timeSlots: [
      { startTime: '18:00', endTime: '19:30' },
      { startTime: '19:40', endTime: '21:10' },
      { startTime: '21:20', endTime: '22:50' },
      { startTime: '23:00', endTime: '00:30' },
      { startTime: '00:40', endTime: '02:10' },
      { startTime: '02:20', endTime: '03:50' }
    ]
  },
  {
    id: 'weekend',
    name: 'Выходная схема',
    timeSlots: [
      { startTime: '09:00', endTime: '10:30' },
      { startTime: '10:45', endTime: '12:15' },
      { startTime: '13:00', endTime: '14:30' },
      { startTime: '14:45', endTime: '16:15' },
      { startTime: '16:30', endTime: '18:00' },
      { startTime: '18:15', endTime: '19:45' }
    ]
  }
];

interface BellSchemeProps {
  selectedSchedule: string;
  onScheduleChange: (scheduleId: string) => void;
  className?: string;
}

export default function BellScheme({
  selectedSchedule,
  onScheduleChange,
  className = ""
}: BellSchemeProps) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <label className="text-sm font-medium text-gray-700">
        Схема звонков:
      </label>
      <select
        value={selectedSchedule}
        onChange={(e) => onScheduleChange(e.target.value)}
        className="px-2 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer"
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
export function getTimeSlotsByScheduleId(scheduleId: string): TimeSlot[] {
  const schedule = BELL_SCHEDULES.find(s => s.id === scheduleId);
  return schedule ? schedule.timeSlots : BELL_SCHEDULES[0].timeSlots;
}