'use server'

import { authorize } from '@/lib/auth/authorization'
import { getDbPool } from '@/lib/db'
import {
  listScheduleAuditEvents,
  type ScheduleAuditCursor,
  type ScheduleAuditEntityType,
  type ScheduleAuditOperation
} from '@/lib/schedule-audit'
import {
  buildAuditPresentation,
  type AuditPresentation
} from '@/lib/audit-presentation'
import {
  enrichAuditEventDisplayNames,
  resolveAuditDisplayNames
} from '@/lib/audit-name-resolution'

export type ScheduleAuditHistoryItem = {
  id: string
  occurredAt: string
  actorLogin: string
  actorRoleCode: string | null
  entityType: ScheduleAuditEntityType
  entityId: number | null
  operation: ScheduleAuditOperation
  reason: string
  presentation: AuditPresentation
  beforeJson: string | null
  afterJson: string | null
}

export async function loadScheduleAuditHistory(input: {
  timetableId: number
  entityType?: ScheduleAuditEntityType | null
  entityId?: number | null
  operation?: 'CREATE' | 'UPDATE' | 'DELETE' | null
  cursor?: ScheduleAuditCursor | null
  limit?: number
}): Promise<
  | {
    success: true
    events: ScheduleAuditHistoryItem[]
    hasMore: boolean
    nextCursor: ScheduleAuditCursor | null
    canViewTechnicalData: boolean
  }
  | {
    success: false
    message: string
    events: []
    hasMore: false
    nextCursor: null
    canViewTechnicalData: false
  }
> {
  const timetableId = Number(input.timetableId)
  if (!Number.isInteger(timetableId) || timetableId <= 0) {
    return {
      success: false,
      message: 'Некорректный ID расписания.',
      events: [],
      hasMore: false,
      nextCursor: null,
      canViewTechnicalData: false
    }
  }

  try {
    const actor = await authorize({
      permission: 'audit.view',
      resource: { type: 'timetable', id: timetableId }
    })
    const pool = await getDbPool()
    const page = await listScheduleAuditEvents(pool, {
      timetableId,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      operation: input.operation ?? null,
      cursor: input.cursor ?? null,
      limit: input.limit
    })
    const displayNames = await resolveAuditDisplayNames(pool, page.events)
    const canViewTechnicalData = actor.roleCode === 'system_admin'
    const events: ScheduleAuditHistoryItem[] = page.events.map((event) => {
      const presentationEvent = enrichAuditEventDisplayNames(event, displayNames)
      return {
        id: event.id,
        occurredAt: event.occurredAt,
        actorLogin: event.actorLogin,
        actorRoleCode: event.actorRoleCode,
        entityType: event.entityType,
        entityId: event.entityId,
        operation: event.operation,
        reason: event.reason,
        presentation: buildAuditPresentation(presentationEvent),
        beforeJson: canViewTechnicalData ? event.beforeJson : null,
        afterJson: canViewTechnicalData ? event.afterJson : null
      }
    })
    return {
      success: true,
      events,
      hasMore: page.hasMore,
      nextCursor: page.nextCursor,
      canViewTechnicalData
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Не удалось загрузить журнал изменений.'
    const migrationMissing = /ScheduleAuditEvent|Invalid object name/i.test(message)
    return {
      success: false,
      events: [],
      hasMore: false,
      nextCursor: null,
      canViewTechnicalData: false,
      message: migrationMissing
        ? 'Журнал ещё не установлен. Выполните sql/update_schedule_audit.sql в базе msu_sched.'
        : message
    }
  }
}
