'use client';

import React from 'react';
import PickerBase, { PickerItem } from './PickerBase';

interface RoomItem {
  id: string | number;
  label: string;
  value: string;
}

interface RoomPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (room: { value: string }) => void;
}

const ROOMS: RoomItem[] = [
  // Большие лекционные аудитории
  { id: 'aud_101', label: 'Ауд. 101 (200 мест)', value: 'Ауд. 101 (200 мест)' },
  { id: 'aud_201', label: 'Ауд. 201 (150 мест)', value: 'Ауд. 201 (150 мест)' }, 
  { id: 'aud_301', label: 'Ауд. 301 (120 мест)', value: 'Ауд. 301 (120 мест)' },
  { id: 'aud_hall', label: 'Актовый зал (300 мест)', value: 'Актовый зал (300 мест)' },
  
  // Средние аудитории
  { id: 'aud_102', label: 'Ауд. 102', value: 'Ауд. 102' },
  { id: 'aud_103', label: 'Ауд. 103', value: 'Ауд. 103' },
  { id: 'aud_104', label: 'Ауд. 104', value: 'Ауд. 104' },
  { id: 'aud_105', label: 'Ауд. 105', value: 'Ауд. 105' },
  { id: 'aud_202', label: 'Ауд. 202', value: 'Ауд. 202' },
  { id: 'aud_203', label: 'Ауд. 203', value: 'Ауд. 203' },
  { id: 'aud_204', label: 'Ауд. 204', value: 'Ауд. 204' },
  { id: 'aud_205', label: 'Ауд. 205', value: 'Ауд. 205' },
  { id: 'aud_302', label: 'Ауд. 302', value: 'Ауд. 302' },
  { id: 'aud_303', label: 'Ауд. 303', value: 'Ауд. 303' },
  { id: 'aud_304', label: 'Ауд. 304', value: 'Ауд. 304' },
  { id: 'aud_305', label: 'Ауд. 305', value: 'Ауд. 305' },
  { id: 'aud_402', label: 'Ауд. 402', value: 'Ауд. 402' },
  { id: 'aud_403', label: 'Ауд. 403', value: 'Ауд. 403' },
  { id: 'aud_404', label: 'Ауд. 404', value: 'Ауд. 404' },
  { id: 'aud_405', label: 'Ауд. 405', value: 'Ауд. 405' },
  
  // Малые семинарские аудитории
  { id: 'aud_11', label: 'Ауд. 11', value: 'Ауд. 11' },
  { id: 'aud_12', label: 'Ауд. 12', value: 'Ауд. 12' },
  { id: 'aud_13', label: 'Ауд. 13', value: 'Ауд. 13' },
  { id: 'aud_14', label: 'Ауд. 14', value: 'Ауд. 14' },
  { id: 'aud_15', label: 'Ауд. 15', value: 'Ауд. 15' },
  { id: 'aud_21', label: 'Ауд. 21', value: 'Ауд. 21' },
  { id: 'aud_22', label: 'Ауд. 22', value: 'Ауд. 22' },
  { id: 'aud_23', label: 'Ауд. 23', value: 'Ауд. 23' },
  { id: 'aud_24', label: 'Ауд. 24', value: 'Ауд. 24' },
  { id: 'aud_25', label: 'Ауд. 25', value: 'Ауд. 25' },
  { id: 'aud_31', label: 'Ауд. 31', value: 'Ауд. 31' },
  { id: 'aud_32', label: 'Ауд. 32', value: 'Ауд. 32' },
  { id: 'aud_33', label: 'Ауд. 33', value: 'Ауд. 33' },
  { id: 'aud_34', label: 'Ауд. 34', value: 'Ауд. 34' },
  { id: 'aud_35', label: 'Ауд. 35', value: 'Ауд. 35' },
  
  // Компьютерные классы
  { id: 'comp_1', label: 'Комп. класс 1', value: 'Комп. класс 1' },
  { id: 'comp_2', label: 'Комп. класс 2', value: 'Комп. класс 2' },
  { id: 'comp_3', label: 'Комп. класс 3', value: 'Комп. класс 3' },
  
  // Лаборатории
  { id: 'lab_phys_1', label: 'Лаб. физики 1', value: 'Лаб. физики 1' },
  { id: 'lab_phys_2', label: 'Лаб. физики 2', value: 'Лаб. физики 2' },
  { id: 'lab_phys_3', label: 'Лаб. физики 3', value: 'Лаб. физики 3' },
  { id: 'lab_chem_1', label: 'Лаб. химии 1', value: 'Лаб. химии 1' },
  { id: 'lab_chem_2', label: 'Лаб. химии 2', value: 'Лаб. химии 2' },
  { id: 'lab_bio', label: 'Лаб. биологии', value: 'Лаб. биологии' },
  
  // Специальные помещения
  { id: 'gym', label: 'Спортзал', value: 'Спортзал' },
  { id: 'library', label: 'Библиотека', value: 'Библиотека' },
  { id: 'conf', label: 'Конференц-зал', value: 'Конференц-зал' }
];

const RoomPicker: React.FC<RoomPickerProps> = ({ isOpen, onClose, onSelect }) => {
  const handleSelect = (room: PickerItem) => {
    onSelect({ value: room.value });
  };

  const handleCustomInput = (value: string) => {
    onSelect({ value });
  };

  return (
    <PickerBase
      isOpen={isOpen}
      onClose={onClose}
      title="Выберите аудиторию"
      items={ROOMS}
      onSelect={handleSelect}
      searchPlaceholder="Поиск аудитории..."
      storageKey="roomPicker"
      allowCustomInput={true}
      customInputPlaceholder="Добавить новую аудиторию"
      onCustomInput={handleCustomInput}
    />
  );
};

export default RoomPicker;