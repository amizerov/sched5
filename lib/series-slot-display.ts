export function formatSeriesSlotTimeRange(startTime: string, endTime: string): string {
  const formatTime = (value: string) => String(value ?? '').trim().slice(0, 5).replace(/^0(?=\d:)/, '')
  const start = formatTime(startTime)
  const end = formatTime(endTime)
  return start && end ? `${start} - ${end}` : 'время не указано'
}
