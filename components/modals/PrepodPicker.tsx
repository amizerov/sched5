'use client';

import { useState, useEffect } from 'react';
import PickerBase, { PickerItem } from './PickerBase';
import { getTeachers, TeacherDisplay } from '@/lib/teachers';

interface PrepodPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (prepod: string, prepodId?: number) => void;
  selectedValue?: string;
  facultyId: number;
  subjectName: string;
}

export default function PrepodPicker({
  isOpen,
  onClose,
  onSelect,
  selectedValue,
  facultyId,
  subjectName
}: PrepodPickerProps) {
  const [teachers, setTeachers] = useState<TeacherDisplay[]>([]);
  const [loading, setLoading] = useState(false);
  const modalTitle = subjectName ? `Преподаватели по ${subjectName}` : 'Выберите преподавателя'

  const formatYearsLabel = (years: number): string => {
    if (years === 1) return '1 год'
    if (years >= 2 && years <= 4) return `${years} года`
    return `${years} лет`
  }

  const formatTeachingPeriod = (teacher: TeacherDisplay): string | null => {
    const firstYear = teacher.firstYear
    const lastYear = teacher.lastYear

    if (firstYear && lastYear) {
      if (firstYear === lastYear) return `в ${firstYear}`
      if (firstYear < lastYear) return `${firstYear}-${lastYear}`
      return `последний год: ${lastYear}`
    }

    if (lastYear) return `последний год: ${lastYear}`
    return null
  }

  // Загружаем преподавателей при открытии модала или изменении параметров
  useEffect(() => {
    if (isOpen && facultyId && subjectName) {
      loadTeachers();
    }
  }, [isOpen, facultyId, subjectName]);

  const loadTeachers = async () => {
    setLoading(true);
    try {
      const teachersData = await getTeachers(facultyId, subjectName);
      setTeachers(teachersData);
    } catch (error) {
      console.error('Ошибка загрузки преподавателей:', error);
    } finally {
      setLoading(false);
    }
  };

  // Конвертируем преподавателей в PickerItem формат
  const items: PickerItem[] = teachers.map((teacher, index) => ({
    id: teacher.id, // Используем реальный ID преподавателя
    label: teacher.initials,
    value: teacher.initials,
    subtitle: [
      `ID: ${teacher.id}`,
      teacher.postName,
      `${formatYearsLabel(teacher.years)} работы`,
      formatTeachingPeriod(teacher)
    ].filter(Boolean).join(' • ')
  }));

  const handleSelect = (item: PickerItem) => {
    // Находим преподавателя по ID для передачи его данных
    const teacher = teachers.find(t => t.id === item.id);
    
    console.log('DEBUG PrepodPicker handleSelect:', {
      item,
      teacher,
      hasTeacherId: teacher?.id
    });
    
    if (teacher) {
      onSelect(item.value, teacher.id);
    } else {
      onSelect(item.value); // Без ID для кастомного ввода
    }
  };

  const handleCustomInput = (value: string) => {
    const formatted = value.trim();
    if (!formatted) return;
    onSelect(formatted); // Без ID для кастомного ввода
  };

  return (
    <PickerBase
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      items={items}
      onSelect={handleSelect}
      selectedValue={selectedValue}
      searchPlaceholder="Поиск преподавателя..."
      storageKey="prepodPickerModal"
      defaultSize={{ width: 500, height: 450 }}
      allowCustomInput={true}
      customInputPlaceholder="Или введите ФИО преподавателя"
      onCustomInput={handleCustomInput}
      loading={loading}
    />
  );
}
