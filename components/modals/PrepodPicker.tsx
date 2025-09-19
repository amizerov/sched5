'use client';

import PickerBase, { PickerItem } from './PickerBase';

// Список преподавателей (базовый набор)
const PREPODS_LIST: string[] = [
  'Иванов И.И.',
  'Петров П.П.',
  'Сидорова А.Н.',
  'Козлов Д.М.',
  'Морозова Е.В.',
  'Федоров С.А.',
  'Новикова М.Л.',
  'Соколов В.Р.',
  'Васильева О.К.',
  'Михайлов А.Г.'
];

interface PrepodPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (prepod: string) => void;
  selectedValue?: string;
  prepods?: string[]; // Опциональный - если не передан, используем PREPODS_LIST
}

export default function PrepodPicker({
  isOpen,
  onClose,
  onSelect,
  selectedValue,
  prepods
}: PrepodPickerProps) {
  // Используем переданных преподавателей или дефолтные
  const prepodsToUse = prepods || PREPODS_LIST;

  // Конвертируем строки в PickerItem формат
  const items: PickerItem[] = prepodsToUse.map((prepod, index) => ({
    id: index,
    label: prepod,
    value: prepod,
    subtitle: `Преподаватель ${index + 1}`
  }));

  const handleSelect = (item: PickerItem) => {
    onSelect(item.value);
  };

  const handleCustomInput = (value: string) => {
    // Добавляем точки если их нет (простая валидация ФИО)
    const formatted = value.includes('.') ? value : `${value} И.О.`;
    onSelect(formatted);
  };

  return (
    <PickerBase
      isOpen={isOpen}
      onClose={onClose}
      title="Выберите преподавателя"
      items={items}
      onSelect={handleSelect}
      selectedValue={selectedValue}
      searchPlaceholder="Поиск преподавателя..."
      storageKey="prepodPickerModal"
      defaultSize={{ width: 500, height: 450 }}
      allowCustomInput={true}
      customInputPlaceholder="Или введите ФИО преподавателя"
      onCustomInput={handleCustomInput}
    />
  );
}