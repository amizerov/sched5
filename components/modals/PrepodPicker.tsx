'use client';

import { useState, useEffect } from 'react';
import PickerBase, { PickerItem } from './PickerBase';
import { getTeachers, TeacherDisplay } from '@/lib/teachers';

interface PrepodPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (prepod: string) => void;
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
    id: index,
    label: teacher.initials,
    value: teacher.initials,
    subtitle: `${teacher.years} ${teacher.years === 1 ? 'год' : teacher.years <= 4 ? 'года' : 'лет'} работы`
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
      loading={loading}
    />
  );
}
