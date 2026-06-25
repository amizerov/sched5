'use client';

import React, { useEffect, useState } from 'react';
import { fetchRoomOptions } from '@/app/audfond/roomActions';
import type { RoomOption } from '@/lib/rooms';
import PickerBase, { PickerItem } from './PickerBase';

interface RoomPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (room: { id?: string | number; value: string }) => void;
  facultyId?: number;
}

type CapacitySort = 'asc' | 'desc';

const RoomPicker: React.FC<RoomPickerProps> = ({ isOpen, onClose, onSelect, facultyId }) => {
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [capacitySort, setCapacitySort] = useState<CapacitySort>('desc');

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

  const getCapacity = (room: RoomOption): number | null => {
    const capacity = Number(room.capacity);
    if (Number.isFinite(capacity) && capacity > 0) return capacity;

    const match = String(room.label ?? '').match(/\((\d+)\s+мест/i);
    if (!match) return null;

    const parsed = Number(match[1]);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };

  const sortedRooms = [...rooms].sort((left, right) => {
    const leftCapacity = getCapacity(left);
    const rightCapacity = getCapacity(right);

    if (leftCapacity == null && rightCapacity == null) {
      return String(left.label).localeCompare(String(right.label), 'ru');
    }
    if (leftCapacity == null) return 1;
    if (rightCapacity == null) return -1;

    return capacitySort === 'asc'
      ? leftCapacity - rightCapacity
      : rightCapacity - leftCapacity;
  });

  const handleSelect = (room: PickerItem) => {
    onSelect({ id: room.id, value: String(room.value) });
  };

  const renderRoomRow = (item: PickerItem, isSelected: boolean) => {
    const room = item as RoomOption;
    const roomToken = room.roomNumber?.trim() || room.roomName?.trim() || String(room.label ?? '');
    const building = room.buildingShort?.trim() || room.buildingName?.trim() || '-';
    const capacityTypes = room.capacityTypes?.trim() || '-';
    const capacity = getCapacity(room);

    return (
      <div
        className={`grid w-full grid-cols-[minmax(150px,1.35fr)_minmax(120px,1fr)_minmax(90px,.75fr)_76px] items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
          isSelected
            ? 'bg-[#dbeafe] text-[#1e3a8a] ring-1 ring-[#60a5fa]'
            : 'hover:bg-[#f8fafc]'
        }`}
      >
        <div className="min-w-0">
          <div className="truncate font-semibold text-[#020817]">Ауд. {roomToken}</div>
          <div className="truncate text-xs text-[#64748b]">{room.label}</div>
        </div>
        <div className="min-w-0 truncate text-[#475569]">{building}</div>
        <div className="min-w-0 truncate text-[#475569]">{capacityTypes}</div>
        <div className="text-right font-semibold text-[#020817]">
          {capacity == null ? '-' : capacity}
        </div>
      </div>
    );
  };

  const tableHeader = (
    <div className="sticky top-0 z-10 grid grid-cols-[minmax(150px,1.35fr)_minmax(120px,1fr)_minmax(90px,.75fr)_76px] gap-3 rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-[#64748b]">
      <div>Аудитория</div>
      <div>Корпус</div>
      <div>Тип</div>
      <button
        type="button"
        className="text-right font-semibold uppercase tracking-wider text-[#2f6f9f] hover:text-[#1d4f72]"
        onClick={(event) => {
          event.stopPropagation();
          setCapacitySort((current) => current === 'asc' ? 'desc' : 'asc');
        }}
      >
        Мест {capacitySort === 'asc' ? '↑' : '↓'}
      </button>
    </div>
  );

  return (
    <PickerBase
      isOpen={isOpen}
      onClose={onClose}
      title="Выберите аудиторию"
      items={sortedRooms}
      onSelect={handleSelect}
      searchPlaceholder="Поиск аудитории..."
      storageKey="roomPicker"
      defaultSize={{ width: 680, height: 560 }}
      allowCustomInput={false}
      loading={loading}
      error={error}
      listHeader={tableHeader}
      renderItem={renderRoomRow}
    />
  );
};

export default RoomPicker;
