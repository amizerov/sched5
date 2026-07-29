'use server'

import { getDbPool, sql } from '@/lib/db'
import type { AudienceType, AudienceOverlapKind } from '@/lib/audienceTypes'

export type AudienceSeriesUsage = {
  id: number
  name: string
  subjectName: string
  lessonType: string
  timetableId: number | null
}

export type AudienceOverlap = {
  audienceId: number
  name: string
  type: AudienceType
  isActive: boolean