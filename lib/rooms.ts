import 'server-only'

import { readFileSync } from 'fs'
import path from 'path'
import mysql from '@/lib/mysql'

const fetchRoomOptionsSqlPath = path.join(process.cwd(), 'sql', 'fetch_room_options.sql')
const productionFetchRoomOptionsSql = process.env.NODE_ENV === 'production'
  ? readFileSync(fetchRoomOptionsSqlPath, 'utf8')
  : null

function getFetchRoomOptionsSql(): string {
  const sqlFile = productionFetchRoomOptionsSql ?? readFileSync(fetchRoomOptionsSqlPath, 'utf8')
  const queryMarker = '-- APP_QUERY_BEGIN'
  const markerIndex = sqlFile.indexOf(queryMarker)
  if (markerIndex < 0) {
    throw new Error(`В ${path.basename(fetchRoomOptionsSqlPath)} отсутствует маркер ${queryMarker}`)
  }
  return sqlFile.slice(markerIndex + queryMarker.length).trim()
}

interface RoomRow {
  room_id: number
  room_number: string | null
  room_name: string | null
  building_name: string | null
  building_short: string | null
  preferred_for_faculty: number | null
  capacity: number | null
  capacity_types: string | null
}

export interface RoomOption {
  id: number
  label: string
  value: string
  subtitle?: string
  roomNumber?: string | null
  roomName?: string | null
  buildingName?: string | null
  buildingShort?: string | null
  preferredForFaculty?: boolean
  capacity?: number | null
  capacityTypes?: string | null
}

function normalizeRoomLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

function isRoomCatalogConnectionError(error: unknown): boolean {
  const code = typeof error === 'object' && error != null && 'code' in error
    ? String((error as { code?: unknown }).code ?? '')
    : ''

  return ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT'].includes(code)
}

function toRoomCatalogErrorMessage(error: unknown): string {
  if (isRoomCatalogConnectionError(error)) {
    return 'Каталог аудиторий недоступен: не удалось подключиться к БД аудиторного фонда. В dev-режиме нужен туннель до сервера с реальной БД lk: ssh -N -L 3307:127.0.0.1:3306 USER@schedule, либо локальный Docker с копией базы.'
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message.trim()
  }

  return 'Не удалось загрузить список аудиторий'
}

function formatRoomLabel(row: RoomRow): string {
  const roomToken = row.room_number?.trim() || row.room_name?.trim() || `#${row.room_id}`
  const buildingToken = row.building_short?.trim() || row.building_name?.trim()
  const capacityToken = row.capacity && row.capacity > 0 ? ` (${row.capacity} мест)` : ''

  if (buildingToken) {
    return `Ауд. ${roomToken}, ${buildingToken}${capacityToken}`
  }

  return `Ауд. ${roomToken}${capacityToken}`
}

function formatRoomSubtitle(row: RoomRow): string | undefined {
  const parts = [row.capacity_types?.trim(), row.building_name?.trim()].filter(Boolean)
  return parts.length > 0 ? parts.join(' • ') : undefined
}

function dedupeRoomOptions(options: RoomOption[]): RoomOption[] {
  const seen = new Set<string>()

  return options.filter((option) => {
    const key = `${Number(option.id) || 0}|${normalizeRoomLabel(option.value)}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

async function getMysqlRoomOptions(facultyId?: number, includeAllFaculties = false): Promise<RoomOption[]> {
  const normalizedFacultyId = Number.isFinite(Number(facultyId)) && Number(facultyId) > 0
    ? Number(facultyId)
    : null

  const connection = await mysql.getConnection()
  let rows: unknown
  try {
    await connection.query('SET @pfid := ?', [normalizedFacultyId])
    await connection.query('SET @include_all := ?', [includeAllFaculties ? 1 : 0])
    ;[rows] = await connection.query(getFetchRoomOptionsSql())
  } finally {
    connection.release()
  }

  return (rows as RoomRow[]).map((row) => ({
    id: row.room_id,
    label: formatRoomLabel(row),
    value: formatRoomLabel(row),
    subtitle: formatRoomSubtitle(row),
    roomNumber: row.room_number,
    roomName: row.room_name,
    buildingName: row.building_name,
    buildingShort: row.building_short,
    preferredForFaculty: Number(row.preferred_for_faculty) === 1,
    capacity: row.capacity,
    capacityTypes: row.capacity_types
  }))
}

export async function getRoomOptions(facultyId?: number): Promise<RoomOption[]> {
  try {
    return dedupeRoomOptions(await getMysqlRoomOptions(facultyId))
  } catch (error) {
    throw new Error(toRoomCatalogErrorMessage(error))
  }
}

export async function getAllRoomOptions(preferredFacultyId?: number): Promise<RoomOption[]> {
  try {
    return dedupeRoomOptions(await getMysqlRoomOptions(preferredFacultyId, true))
  } catch (error) {
    throw new Error(toRoomCatalogErrorMessage(error))
  }
}

export async function resolveRoomIdByLabel(roomLabel: string, facultyId?: number): Promise<number | null> {
  const normalizedLabel = normalizeRoomLabel(String(roomLabel ?? ''))
  if (!normalizedLabel) return null

  const roomOptions = await getRoomOptions(facultyId)
  const matchedRoom = roomOptions.find((room) => normalizeRoomLabel(room.value) === normalizedLabel)

  if (!matchedRoom) return null

  const roomId = Number(matchedRoom.id)
  return Number.isFinite(roomId) && roomId > 0 ? roomId : null
}

export async function resolveRoomLabelById(roomId: number | string | null | undefined, facultyId?: number): Promise<string | null> {
  const normalizedRoomId = Number(roomId)
  if (!Number.isFinite(normalizedRoomId) || normalizedRoomId <= 0) return null

  const roomOptions = await getRoomOptions(facultyId)
  const matchedRoom = roomOptions.find((room) => Number(room.id) === normalizedRoomId)

  return matchedRoom?.value?.trim() || matchedRoom?.label?.trim() || null
}
