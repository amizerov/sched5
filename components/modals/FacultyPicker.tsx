'use client';

import PickerBase, { PickerItem } from './PickerBase';
import { Faculty } from '@/app/groups/actions';

// Список факультетов
const FACULTIES_LIST: Faculty[] = [
  { Nfirm: 1, Firm_Name: 'Физический факультет' },
  { Nfirm: 2, Firm_Name: 'Математический факультет' },
  { Nfirm: 3, Firm_Name: 'Химический факультет' },
  { Nfirm: 4, Firm_Name: 'Биологический факультет' },
  { Nfirm: 5, Firm_Name: 'Геологический факультет' },
  { Nfirm: 6, Firm_Name: 'Географический факультет' },
  { Nfirm: 7, Firm_Name: 'Исторический факультет' },
  { Nfirm: 8, Firm_Name: 'Филологический факультет' },
  { Nfirm: 9, Firm_Name: 'Философский факультет' },
  { Nfirm: 10, Firm_Name: 'Экономический факультет' },
  { Nfirm: 11, Firm_Name: 'Юридический факультет' },
  { Nfirm: 12, Firm_Name: 'Психологический факультет' }
];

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