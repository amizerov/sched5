'use client';

import PickerBase, { PickerItem } from './PickerBase';

// Список предметов
const SUBJECTS_LIST: string[] = [
  'Математический анализ',
  'Линейная алгебра',
  'Аналитическая геометрия',
  'Общая физика',
  'Теоретическая механика',
  'Молекулярная физика',
  'Электричество и магнетизм',
  'Оптика',
  'Атомная физика',
  'Квантовая механика',
  'Термодинамика',
  'Статистическая физика',
  'Программирование',
  'Численные методы',
  'Методы математической физики'
];

interface SubjectPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (subject: string) => void;
  selectedValue?: string;
  subjects?: string[]; // Опциональный - если не передан, используем SUBJECTS_LIST
}

export default function SubjectPicker({
  isOpen,
  onClose,
  onSelect,
  selectedValue,
  subjects
}: SubjectPickerProps) {
  // Используем переданные предметы или дефолтные
  const subjectsToUse = subjects || SUBJECTS_LIST;

  // Конвертируем строки в PickerItem формат
  const items: PickerItem[] = subjectsToUse.map((subject, index) => ({
    id: index,
    label: subject,
    value: subject
  }));

  const handleSelect = (item: PickerItem) => {
    onSelect(item.value);
  };

  const handleCustomInput = (value: string) => {
    onSelect(value);
  };

  return (
    <PickerBase
      isOpen={isOpen}
      onClose={onClose}
      title="Выберите предмет"
      items={items}
      onSelect={handleSelect}
      selectedValue={selectedValue}
      searchPlaceholder="Поиск предмета..."
      storageKey="subjectPickerModal"
      defaultSize={{ width: 500, height: 400 }}
      allowCustomInput={true}
      customInputPlaceholder="Или введите свой предмет"
      onCustomInput={handleCustomInput}
    />
  );
}