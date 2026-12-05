'use client';

import { useState, useEffect } from 'react';
import PickerBase, { PickerItem } from './PickerBase';
import { getFaculties, Faculty } from '@/app/groups/actions';

interface SelectFacultyModalProps {
  isOpen: boolean;
  onClose: () => void;
  faculties?: Faculty[]; // Опциональный - если не передан, загружаем через getFaculties
  onSelect: (faculty: Faculty) => void;
  selectedFacName: string;
  allowSelection?: boolean;
}

export default function SelectFacultyModal({ 
  isOpen, 
  onClose, 
  faculties, 
  onSelect, 
  selectedFacName,
  allowSelection = true
}: SelectFacultyModalProps) {
  const [loadedFaculties, setLoadedFaculties] = useState<Faculty[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>('');

  // Загружаем факультеты если они не переданы через пропсы и модалка открыта
  useEffect(() => {
    if (isOpen && !faculties) {
      const loadFaculties = async () => {
        try {
          setIsLoading(true);
          setError('');
          const facultiesData = await getFaculties();
          setLoadedFaculties(facultiesData);
        } catch (err) {
          setError('Ошибка загрузки факультетов');
          console.error('Error loading faculties:', err);
        } finally {
          setIsLoading(false);
        }
      };

      loadFaculties();
    }
  }, [isOpen, faculties]);

  // Используем переданные факультеты или загруженные
  const facultiesToUse = faculties || loadedFaculties;

  // Если загружаем данные, показываем состояние загрузки
  if (!allowSelection) return null;

  if (isLoading) {
    return (
      <PickerBase
        isOpen={isOpen}
        onClose={onClose}
        title="Выберите факультет"
        items={[]}
        onSelect={() => {}}
        selectedValue=""
        searchPlaceholder="Загрузка..."
        storageKey="selectFacultyModal"
        defaultSize={{ width: 500, height: 400 }}
        allowCustomInput={false}
        loading={true}
      />
    );
  }

  // Если ошибка загрузки
  if (error) {
    return (
      <PickerBase
        isOpen={isOpen}
        onClose={onClose}
        title="Выберите факультет"
        items={[]}
        onSelect={() => {}}
        selectedValue=""
        searchPlaceholder="Ошибка загрузки"
        storageKey="selectFacultyModal"
        defaultSize={{ width: 500, height: 400 }}
        allowCustomInput={false}
        error={error}
      />
    );
  }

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
