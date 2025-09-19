'use client';

import PickerBase, { PickerItem } from './PickerBase';

// Список групп (базовый набор по факультетам и курсам)
const GROUPS_LIST: string[] = [
  // 1 курс
  'Г1-1', 'Г1-2', 'Г1-3', 'Г1-4',
  // 2 курс  
  'Г2-1', 'Г2-2', 'Г2-3', 'Г2-4',
  // 3 курс
  'Г3-1', 'Г3-2', 'Г3-3', 'Г3-4',
  // 4 курс
  'Г4-1', 'Г4-2', 'Г4-3', 'Г4-4',
  // Магистратура
  'М1-1', 'М1-2', 'М2-1', 'М2-2',
  // Аспирантура
  'А1', 'А2', 'А3', 'А4'
];

interface GroupPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (group: string) => void;
  selectedValue?: string;
  groups?: string[]; // Опциональный - если не передан, используем GROUPS_LIST
}

export default function GroupPicker({
  isOpen,
  onClose,
  onSelect,
  selectedValue,
  groups
}: GroupPickerProps) {
  // Используем переданные группы или дефолтные
  const groupsToUse = groups || GROUPS_LIST;

  // Конвертируем строки в PickerItem формат с дополнительной информацией
  const items: PickerItem[] = groupsToUse.map((group, index) => {
    let subtitle = 'Группа';
    
    // Определяем тип группы для subtitle
    if (group.startsWith('Г1-')) subtitle = '1 курс, бакалавриат';
    else if (group.startsWith('Г2-')) subtitle = '2 курс, бакалавриат';
    else if (group.startsWith('Г3-')) subtitle = '3 курс, бакалавриат';
    else if (group.startsWith('Г4-')) subtitle = '4 курс, бакалавриат';
    else if (group.startsWith('М1-')) subtitle = '1 курс, магистратура';
    else if (group.startsWith('М2-')) subtitle = '2 курс, магистратура';
    else if (group.startsWith('А')) subtitle = 'Аспирантура';
    
    return {
      id: index,
      label: group,
      value: group,
      subtitle: subtitle
    };
  });

  const handleSelect = (item: PickerItem) => {
    onSelect(item.value);
  };

  const handleCustomInput = (value: string) => {
    // Приводим к верхнему регистру для единообразия
    const formatted = value.toUpperCase().trim();
    onSelect(formatted);
  };

  return (
    <PickerBase
      isOpen={isOpen}
      onClose={onClose}
      title="Выберите группу"
      items={items}
      onSelect={handleSelect}
      selectedValue={selectedValue}
      searchPlaceholder="Поиск группы..."
      storageKey="groupPickerModal"
      defaultSize={{ width: 500, height: 500 }}
      allowCustomInput={true}
      customInputPlaceholder="Или введите название группы (например, Г1-5)"
      onCustomInput={handleCustomInput}
    />
  );
}