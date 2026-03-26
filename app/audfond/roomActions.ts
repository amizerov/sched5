'use server';

import { getRoomOptions, type RoomOption } from '@/lib/rooms';

export async function fetchRoomOptions(facultyId?: number): Promise<{
  success: boolean;
  rooms?: RoomOption[];
  error?: string;
}> {
  try {
    const rooms = await getRoomOptions(facultyId);
    return { success: true, rooms };
  } catch (error) {
    console.error('[roomActions] failed to load rooms:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Не удалось загрузить список аудиторий'
    };
  }
}