'use server';

import { getAllRoomOptions, type RoomOption } from '@/lib/rooms';

export async function fetchRoomOptions(facultyId?: number): Promise<{
  success: boolean;
  rooms?: RoomOption[];
  error?: string;
}> {
  try {
    const rooms = await getAllRoomOptions(facultyId);
    return { success: true, rooms };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Не удалось загрузить список аудиторий';
    console.warn('[roomActions] failed to load rooms:', message);
    return {
      success: false,
      error: message
    };
  }
}
