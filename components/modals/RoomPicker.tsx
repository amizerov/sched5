'use client';

import React, { useEffect, useState } from 'react';
import { fetchRoomOptions } from '@/app/audfond/roomActions';
import PickerBase, { PickerItem } from './PickerBase';

interface RoomPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (room: { id?: string | number; value: string }) => void;
  facultyId?: number;
}

const RoomPicker: React.FC<RoomPickerProps> = ({ isOpen, onClose, onSelect, facultyId }) => {
  const [rooms, setRooms] = useState<PickerItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    let isCancelled = false;

    const loadRooms = async () => {
      setLoading(true);
      setError('');

      try {
        const payload = await fetchRoomOptions(facultyId);

        if (!payload.success) {
          throw new Error(payload.error || 'Не удалось загрузить список аудиторий');
        }

        if (!isCancelled) {
          setRooms(Array.isArray(payload.rooms) ? payload.rooms : []);
        }
      } catch (err) {
        if (!isCancelled) {
          setError(err instanceof Error ? err.message : 'Не удалось загрузить список аудиторий');
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    void loadRooms();

    return () => {
      isCancelled = true;
    };
  }, [facultyId, isOpen]);

  const handleSelect = (room: PickerItem) => {
    onSelect({ id: room.id, value: String(room.value) });
  };

  const handleCustomInput = (value: string) => {
    onSelect({ value });
  };

  return (
    <PickerBase
      isOpen={isOpen}
      onClose={onClose}
      title="Выберите аудиторию"
      items={rooms}
      onSelect={handleSelect}
      searchPlaceholder="Поиск аудитории..."
      storageKey="roomPicker"
      allowCustomInput={false}
      customInputPlaceholder="Добавить новую аудиторию"
      onCustomInput={handleCustomInput}
      loading={loading}
      error={error}
    />
  );
};

export default RoomPicker;
