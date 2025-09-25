'use client';

import { get } from 'http';
import PickerBase, { PickerItem } from './PickerBase';
import { getFaculties, Faculty } from '@/app/groups/actions';

// Список факультетов
const FACULTIES_LIST: Faculty[] = await getFaculties();

interface SelectFacultyModalProps {
  isOpen: boolean;
  onClose: () => void;
  faculties?: Faculty[]; // Опциональный - если не передан, используем FACULTIES_LIST
  onSelect: (faculty: Faculty) => void;
  selectedFacName: string;
}

export default function SelectFacultyModal({ 
  isOpen, 
  onClose, 
  faculties, 
  onSelect, 
  selectedFacName 
}: SelectFacultyModalProps) {
  // Используем переданные факультеты или дефолтные
  const facultiesToUse = faculties || FACULTIES_LIST;

  // Конвертируем Faculty в PickerItem формат
  const items: PickerItem[] = facultiesToUse.map((faculty) => ({
    id: faculty.Nfirm,
    label: faculty.Firm_Name,
    value: faculty.Firm_Name,
    subtitle: `ID: ${faculty.Nfirm}`
  }));

  const handleSelect = (item: PickerItem) => {
    const faculty = facultiesToUse.find(f => f.Firm_Name === item.value);
    if (faculty) {
      onSelect(faculty);
    }
  };

  return (
    <PickerBase
      isOpen={isOpen}
      onClose={onClose}
      title="Выберите факультет"
      items={items}
      onSelect={handleSelect}
      selectedValue={selectedFacName}
      searchPlaceholder="Поиск факультета..."
      storageKey="selectFacultyModal"
      defaultSize={{ width: 500, height: 400 }}
      allowCustomInput={false}
    />
  );
}