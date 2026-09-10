export const ROOM_OCCUPANCY_LESSON_TONE_LEGEND = [
  { key: 'lecture', label: 'Лекция', className: 'border-amber-200 bg-amber-50 text-amber-950' },
  { key: 'seminar', label: 'Семинар', className: 'border-blue-200 bg-blue-50 text-blue-950' },
  { key: 'practice', label: 'Практика', className: 'border-emerald-200 bg-emerald-50 text-emerald-950' },
  { key: 'laboratory', label: 'Лабораторная', className: 'border-violet-200 bg-violet-50 text-violet-950' },
  { key: 'unknown', label: 'Тип не указан', className: 'border-slate-200 bg-slate-50 text-slate-900' }
] as const

export type RoomOccupancyLessonToneKey = typeof ROOM_OCCUPANCY_LESSON_TONE_LEGEND[number]['key']

export function roomOccupancyLessonToneKey(classTypeText: string): RoomOccupancyLessonToneKey {
  const normalized = classTypeText.trim().toLocaleLowerCase('ru-RU').replaceAll('ё', 'е')
  if (normalized.includes('лекц')) return 'lecture'
  if (normalized.includes('сем')) return 'seminar'
  if (normalized.includes('практ')) return 'practice'
  if (normalized.includes('лаб')) return 'laboratory'
  return 'unknown'
}

export function roomOccupancyLessonTone(classTypeText: string): string {
  const key = roomOccupancyLessonToneKey(classTypeText)
  return ROOM_OCCUPANCY_LESSON_TONE_LEGEND.find((tone) => tone.key === key)!.className
}
