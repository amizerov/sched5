'use server'

import { authorize } from '@/lib/auth/authorization'
import { getDbPool } from '@/lib/db'
import {
  listScheduleAuditEvents,
  type ScheduleAuditEntityType,
  type ScheduleAuditEvent
} from '@/lib/schedule-audit'

export async function loadScheduleAuditHistory(input: {
  timetableId: number
  entityType?: ScheduleAuditEntityType | null
  entityId?: number | null
  limit?: number
}): Promise<
  | { success: true; events: ScheduleAuditEvent[] }
  | { success: false; message: string; events: [] }
> {
  const timetableId = Number(input.timetableId)
  if (!Number.isInteger(timetableId) || timetableId <= 0) {
    return { success: false, message: 'Некорректный ID расписания.', events: [] }
  }

  try {
    await authorize({
      permission: 'audit.view',
      resource: { type: 'timetable', id: timetableId }
    })
    const pool = await getDbPool()
    const events = await listScheduleAuditEvents(pool, {
      timetableId,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      limit: input.limit
    })
    return { success: true, events }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Не удалось загрузить журнал изменений.'
    const migrationMissing = /ScheduleAuditEvent|Invalid object name/i.test(message)
    return {
      success: false,
      events: [],
      message: migrationMissing
        ? 'Журнал ещё не установлен. Выполните sql/update_schedule_audit.sql в базе msu_sched.'
        : message
    }
  }
}
