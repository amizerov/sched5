'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { fetchRoomOptions } from '@/app/audfond/roomActions';
import type { RoomOption } from '@/lib/rooms';
import PickerBase, { PickerItem } from './PickerBase';

interface RoomPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (room: { id?: string | number; value: string }) => void;
  facultyId?: number;
}

type SortColumn = 'room' | 'building' | 'type' | 'capacity';
type SortDirection = 'asc' | 'desc';
type SortState = { column: SortColumn; direction: SortDirection };
type RoomPickerPreferences = {
  sort: SortState;
  buildingFilter: string;
  typeFilter: string;
  capacityFilter: string;
};

const DEFAULT_SORT: SortState = { column: 'capacity', direction: 'desc' };
const PREFERENCES_STORAGE_KEY_PREFIX = 'schedule.roomPicker.preferences.v2';
const LEGACY_PREFERENCES_STORAGE_KEY_PREFIX = 'schedule.roomPicker.preferences.v1';
const FACULTY_ROOMS_FILTER = '__current_faculty_rooms__';
const LEGACY_FACULTY_BUILDINGS_FILTER = '__current_faculty_buildings__';
const SORT_COLUMNS = new Set<SortColumn>(['room', 'building', 'type', 'capacity']);

function preferencesStorageKey(facultyId?: number): string {
  return `${PREFERENCES_STORAGE_KEY_PREFIX}:${facultyId ?? 'all'}`;
}

function legacyPreferencesStorageKey(facultyId?: number): string {
  return `${LEGACY_PREFERENCES_STORAGE_KEY_PREFIX}:${facultyId ?? 'all'}`;
}

function isSortState(value: unknown): value is SortState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<SortState>;
  return SORT_COLUMNS.has(candidate.column as SortColumn)
    && (candidate.direction === 'asc' || candidate.direction === 'desc');
}

function getRoomToken(room: RoomOption): string {
  return room.roomNumber?.trim() || room.roomName?.trim() || String(room.label ?? '');
}

function getBuilding(room: RoomOption): string {
  return room.buildingShort?.trim() || room.buildingName?.trim() || '-';
}

function getCapacityType(room: RoomOption): string {
  return room.capacityTypes?.trim() || '-';
}

function getCapacity(room: RoomOption): number | null {
  const capacity = Number(room.capacity);
  if (Number.isFinite(capacity) && capacity > 0) return capacity;

  const match = String(room.label ?? '').match(/\((\d+)\s+мест/i);
  if (!match) return null;

  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

const RoomPicker: React.FC<RoomPickerProps> = ({ isOpen, onClose, onSelect, facultyId }) => {
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [buildingFilter, setBuildingFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [capacityFilter, setCapacityFilter] = useState('');
  const [restoredPreferencesKey, setRestoredPreferencesKey] = useState<string | null>(null);
  const currentPreferencesKey = preferencesStorageKey(facultyId);

  useEffect(() => {
    if (!isOpen) return;

    setRestoredPreferencesKey(null);
    let hasSavedPreferences = false;
    let restoredBuildingFilter = '';
    try {
      const currentSaved = window.localStorage.getItem(currentPreferencesKey);
      const saved = currentSaved ?? window.localStorage.getItem(legacyPreferencesStorageKey(facultyId));
      const parsed = saved ? JSON.parse(saved) as Partial<RoomPickerPreferences> : null;
      const savedBuildingFilter = typeof parsed?.buildingFilter === 'string' ? parsed.buildingFilter : '';
      restoredBuildingFilter = savedBuildingFilter === LEGACY_FACULTY_BUILDINGS_FILTER
        ? FACULTY_ROOMS_FILTER
        : savedBuildingFilter;
      hasSavedPreferences = currentSaved != null
        ? parsed != null && typeof parsed === 'object'
        : Boolean(restoredBuildingFilter);
      setSort(isSortState(parsed?.sort) ? parsed.sort : DEFAULT_SORT);
      setBuildingFilter(restoredBuildingFilter);
      setTypeFilter(typeof parsed?.typeFilter === 'string' ? parsed.typeFilter : '');
      setCapacityFilter(typeof parsed?.capacityFilter === 'string' ? parsed.capacityFilter : '');
    } catch (preferencesError) {
      console.warn('Failed to restore room picker preferences', preferencesError);
      setSort(DEFAULT_SORT);
      setBuildingFilter('');
      setTypeFilter('');
      setCapacityFilter('');
    }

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
          const loadedRooms = Array.isArray(payload.rooms) ? payload.rooms : [];
          const availableBuildings = new Set(loadedRooms.map(getBuilding));
          const preferredBuildings = new Set(loadedRooms
            .filter((room) => room.preferredForFaculty)
            .map(getBuilding));
          const availableTypes = new Set(loadedRooms.map(getCapacityType));
          const availableCapacities = new Set(loadedRooms.map(getCapacity).filter((value) => value != null).map(String));
          setRooms(loadedRooms);
          setBuildingFilter(() => {
            if (!hasSavedPreferences) {
              return preferredBuildings.size > 0 ? FACULTY_ROOMS_FILTER : '';
            }
            if (restoredBuildingFilter === FACULTY_ROOMS_FILTER) {
              return preferredBuildings.size > 0 ? restoredBuildingFilter : '';
            }
            return !restoredBuildingFilter || availableBuildings.has(restoredBuildingFilter)
              ? restoredBuildingFilter
              : '';
          });
          setTypeFilter((current) => (!current || availableTypes.has(current) ? current : ''));
          setCapacityFilter((current) => (!current || availableCapacities.has(current) ? current : ''));
        }
      } catch (err) {
        if (!isCancelled) {
          setError(err instanceof Error ? err.message : 'Не удалось загрузить список аудиторий');
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
          setRestoredPreferencesKey(currentPreferencesKey);
        }
      }
    };

    void loadRooms();

    return () => {
      isCancelled = true;
    };
  }, [currentPreferencesKey, facultyId, isOpen]);

  useEffect(() => {
    if (!isOpen || restoredPreferencesKey !== currentPreferencesKey) return;

    try {
      const preferences: RoomPickerPreferences = {
        sort,
        buildingFilter,
        typeFilter,
        capacityFilter
      };
      window.localStorage.setItem(currentPreferencesKey, JSON.stringify(preferences));
    } catch (preferencesError) {
      console.warn('Failed to save room picker preferences', preferencesError);
    }
  }, [buildingFilter, capacityFilter, currentPreferencesKey, isOpen, restoredPreferencesKey, sort, typeFilter]);

  const buildingOptions = useMemo(() => Array.from(new Set(rooms.map(getBuilding)))
    .sort((left, right) => left.localeCompare(right, 'ru', { numeric: true })), [rooms]);
  const preferredBuildings = useMemo(() => Array.from(new Set(rooms
    .filter((room) => room.preferredForFaculty)
    .map(getBuilding)))
    .sort((left, right) => left.localeCompare(right, 'ru', { numeric: true })), [rooms]);
  const typeOptions = useMemo(() => Array.from(new Set(rooms.map(getCapacityType)))
    .sort((left, right) => left.localeCompare(right, 'ru', { numeric: true })), [rooms]);
  const capacityOptions = useMemo(() => Array.from(new Set(rooms
    .map(getCapacity)
    .filter((value): value is number => value != null)))
    .sort((left, right) => left - right), [rooms]);

  const filteredAndSortedRooms = useMemo(() => {
    const filtered = rooms.filter((room) => {
      if (buildingFilter === FACULTY_ROOMS_FILTER && !room.preferredForFaculty) return false;
      if (buildingFilter && buildingFilter !== FACULTY_ROOMS_FILTER && getBuilding(room) !== buildingFilter) return false;
      if (typeFilter && getCapacityType(room) !== typeFilter) return false;
      if (capacityFilter && String(getCapacity(room) ?? '') !== capacityFilter) return false;
      return true;
    });

    const direction = sort.direction === 'asc' ? 1 : -1;
    return filtered.sort((left, right) => {
      let result = 0;

      if (sort.column === 'capacity') {
        const leftCapacity = getCapacity(left);
        const rightCapacity = getCapacity(right);
        if (leftCapacity == null && rightCapacity != null) return 1;
        if (leftCapacity != null && rightCapacity == null) return -1;
        result = (leftCapacity ?? 0) - (rightCapacity ?? 0);
      } else {
        const leftValue = sort.column === 'room'
          ? getRoomToken(left)
          : sort.column === 'building'
            ? getBuilding(left)
            : getCapacityType(left);
        const rightValue = sort.column === 'room'
          ? getRoomToken(right)
          : sort.column === 'building'
            ? getBuilding(right)
            : getCapacityType(right);
        result = leftValue.localeCompare(rightValue, 'ru', { numeric: true, sensitivity: 'base' });
      }

      if (result !== 0) return result * direction;
      return getRoomToken(left).localeCompare(getRoomToken(right), 'ru', { numeric: true, sensitivity: 'base' });
    });
  }, [buildingFilter, capacityFilter, rooms, sort, typeFilter]);

  const toggleSort = (column: SortColumn) => {
    setSort((current) => ({
      column,
      direction: current.column === column && current.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const sortMarker = (column: SortColumn) => sort.column === column
    ? (sort.direction === 'asc' ? '↑' : '↓')
    : '';

  const handleSelect = (room: PickerItem) => {
    onSelect({ id: room.id, value: String(room.value) });
  };

  const renderRoomRow = (item: PickerItem, isSelected: boolean) => {
    const room = item as RoomOption;
    const roomToken = getRoomToken(room);
    const building = getBuilding(room);
    const capacityTypes = getCapacityType(room);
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
    <div className="sticky top-0 z-10 grid grid-cols-[minmax(150px,1.35fr)_minmax(120px,1fr)_minmax(90px,.75fr)_90px] gap-3 rounded-md border border-[#d6dee8] bg-[#f8fafc] px-3 py-2 text-xs text-[#64748b] shadow-sm">
      <div className="flex min-w-0 items-center">
        <button type="button" onClick={() => toggleSort('room')} className="cursor-pointer text-left font-semibold uppercase tracking-wider hover:text-[#1d4f72]">
          Аудитория <span className={sort.column === 'room' ? 'text-[#2f6f9f]' : 'text-[#94a3b8]'}>{sortMarker('room')}</span>
        </button>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-1">
        <button type="button" onClick={() => toggleSort('building')} className="min-w-0 cursor-pointer truncate text-left font-semibold uppercase tracking-wider hover:text-[#1d4f72]">
          Корпус <span className={sort.column === 'building' ? 'text-[#2f6f9f]' : 'text-[#94a3b8]'}>{sortMarker('building')}</span>
        </button>
        <label className="group relative h-6 w-6 shrink-0" title={buildingFilter === FACULTY_ROOMS_FILTER ? `Аудитории текущего факультета; корпуса: ${preferredBuildings.join(', ')}` : buildingFilter ? `Корпус: ${buildingFilter}` : 'Фильтр по корпусу'}>
          <select value={buildingFilter} onChange={(event) => setBuildingFilter(event.target.value)} className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0" aria-label="Фильтр по корпусу">
            <option value="">Все корпуса</option>
            {preferredBuildings.length > 0 ? (
              <option value={FACULTY_ROOMS_FILTER}>Аудитории текущего факультета</option>
            ) : null}
            {buildingOptions.map((building) => <option key={building} value={building}>{building}</option>)}
          </select>
          <span className={`flex h-6 w-6 items-center justify-center rounded border text-[11px] transition-colors ${buildingFilter ? 'border-[#334155] bg-[#475569] text-white' : 'border-[#cbd5e1] bg-white text-[#64748b] group-hover:bg-[#e2e8f0]'}`} aria-hidden="true">▼</span>
        </label>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-1">
        <button type="button" onClick={() => toggleSort('type')} className="min-w-0 cursor-pointer truncate text-left font-semibold uppercase tracking-wider hover:text-[#1d4f72]">
          Тип <span className={sort.column === 'type' ? 'text-[#2f6f9f]' : 'text-[#94a3b8]'}>{sortMarker('type')}</span>
        </button>
        <label className="group relative h-6 w-6 shrink-0" title={typeFilter ? `Тип: ${typeFilter}` : 'Фильтр по типу аудитории'}>
          <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0" aria-label="Фильтр по типу аудитории">
            <option value="">Все типы</option>
            {typeOptions.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
          <span className={`flex h-6 w-6 items-center justify-center rounded border text-[11px] transition-colors ${typeFilter ? 'border-[#334155] bg-[#475569] text-white' : 'border-[#cbd5e1] bg-white text-[#64748b] group-hover:bg-[#e2e8f0]'}`} aria-hidden="true">▼</span>
        </label>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-1">
        <button type="button" onClick={() => toggleSort('capacity')} className="min-w-0 cursor-pointer text-right font-semibold uppercase tracking-wider hover:text-[#1d4f72]">
          Мест <span className={sort.column === 'capacity' ? 'text-[#2f6f9f]' : 'text-[#94a3b8]'}>{sortMarker('capacity')}</span>
        </button>
        <label className="group relative h-6 w-6 shrink-0" title={capacityFilter ? `Количество мест: ${capacityFilter}` : 'Фильтр по количеству мест'}>
          <select value={capacityFilter} onChange={(event) => setCapacityFilter(event.target.value)} className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0" aria-label="Фильтр по количеству мест">
            <option value="">Любое количество</option>
            {capacityOptions.map((capacity) => <option key={capacity} value={capacity}>{capacity}</option>)}
          </select>
          <span className={`flex h-6 w-6 items-center justify-center rounded border text-[11px] transition-colors ${capacityFilter ? 'border-[#334155] bg-[#475569] text-white' : 'border-[#cbd5e1] bg-white text-[#64748b] group-hover:bg-[#e2e8f0]'}`} aria-hidden="true">▼</span>
        </label>
      </div>
    </div>
  );

  return (
    <PickerBase
      isOpen={isOpen}
      onClose={onClose}
      title="Выберите аудиторию"
      items={filteredAndSortedRooms}
      onSelect={handleSelect}
      searchPlaceholder="Поиск аудитории..."
      searchInHeader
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
