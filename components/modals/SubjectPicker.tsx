'use client';

import { useEffect, useState } from 'react';
import PickerBase, { PickerItem } from './PickerBase';
import { getSubjects, Subject } from '@/lib/subjects';

interface SubjectPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (subject: string, hours?: { lect: number; sem: number; lab: number; pract: number }, subjectId?: number) => void;
  selectedValue?: string;
  subjects?: string[]; // Опциональный - статичный список
  // Параметры для загрузки из БД
  facultyId?: number;  // Изменено на ID факультета
  course?: string;
  studyYear?: string;
  semester?: string;
  typeBusinessId?: number; // Тип бизнеса (1 - бакалавр, 2 - магистр, 3 - специалист)
  formEducId?: number;
  subPlanId?: number;
  planId?: number;
}

export default function SubjectPicker({
  isOpen,
  onClose,
  onSelect,
  selectedValue,
  subjects,
  facultyId,
  course,
  studyYear,
  semester,
  typeBusinessId = 1,
  formEducId,
  subPlanId,
  planId
}: SubjectPickerProps) {
  const [dbSubjects, setDbSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');

  const findSubjectMatch = (value: string, subjects: Subject[]): Subject | undefined => {
    const normalized = String(value || '').trim();
    if (!normalized) return undefined;

    return subjects.find((subject) => {
      const displayName = String(subject.Display_Name || subject.Subject_Name || '').trim();
      const subjectName = String(subject.Subject_Name || '').trim();
      return displayName === normalized || subjectName === normalized;
    });
  };

  // Загрузка предметов из БД при изменении параметров
  useEffect(() => {
    if (!isOpen || !facultyId || !course || !studyYear || !semester) return;
    
    const loadSubjects = async () => {
      setLoading(true);
      setError('');
      
      try {
        // Вычисляем год поступления из курса и учебного года
        const currentYear = parseInt(studyYear.split('-')[0]); // "2025-2026" -> 2025
        const courseNumber = parseInt(course.replace(/\D/g, '')); // "1-ый" -> 1
        const yearEnter = currentYear - courseNumber + 1;
        
        // Преобразуем семестр в число (1 или 2)
        const semesterNumber = semester.toLowerCase().includes('осенний') ? 1 : 2;
        
        const result = await getSubjects(facultyId, yearEnter, currentYear, semesterNumber, typeBusinessId, formEducId, subPlanId, planId);
        
        if (result.success && result.subjects) {
          console.log('Загруженные предметы:', result.subjects.length, 'предметов');
          
          // Не группируем предметы, а показываем каждый с указанием программы
          const subjectsWithPrograms = result.subjects.map(subject => ({
            ...subject,
            // Добавляем программу к названию если есть дубликаты
            Display_Name: subject.Sub_Plan_Name && subject.Sub_Plan_Name !== subject.Subject_Name
              ? `${subject.Subject_Name} (${subject.Sub_Plan_Name})`
              : subject.Subject_Name
          }));
          
          setDbSubjects(subjectsWithPrograms);
        } else {
          setError(result.error || 'Ошибка загрузки предметов');
        }
      } catch (err) {
        setError('Ошибка соединения с базой данных');
      } finally {
        setLoading(false);
      }
    };
    
    loadSubjects();
  }, [isOpen, facultyId, course, studyYear, semester, typeBusinessId, formEducId, subPlanId, planId]);

  // Определяем, какие предметы использовать
  let subjectsToUse: string[] = [];
  let subjectsData: Subject[] = [];
  
  if (subjects) {
    // Используем переданный статичный список
    subjectsToUse = subjects;
  } else if (dbSubjects.length > 0) {
    // Используем предметы из БД, используя Display_Name или Subject_Name
    subjectsToUse = dbSubjects.map(s => s.Display_Name || s.Subject_Name);
    subjectsData = dbSubjects;
  }

  const normalizedSelectedValue = String(selectedValue || '').trim();
  const selectedSubjectData = findSubjectMatch(normalizedSelectedValue, subjectsData);

  if (normalizedSelectedValue && !selectedSubjectData && !subjectsToUse.includes(normalizedSelectedValue)) {
    subjectsToUse = [normalizedSelectedValue, ...subjectsToUse];
  }
  // Если нет данных - показываем пустой список или сообщение о загрузке

  // Конвертируем в PickerItem формат
  const items: PickerItem[] = subjectsToUse.map((subject, index) => {
    const subjectData = findSubjectMatch(subject, subjectsData);
    
    let subtitle = '';
    if (subjectData) {
      const hours = [];
      if (subjectData.Lect_Hours > 0) hours.push(`Лек: ${subjectData.Lect_Hours}ч`);
      if (subjectData.Sem_Hours > 0) hours.push(`Сем: ${subjectData.Sem_Hours}ч`);
      if (subjectData.Lab_Hours > 0) hours.push(`Лаб: ${subjectData.Lab_Hours}ч`);
      if (subjectData.Pract_Hours > 0) hours.push(`Пр: ${subjectData.Pract_Hours}ч`);
      
      // Добавляем ID предмета, часы и группы
      const hoursText = hours.length > 0 ? hours.join(', ') : '';
      const parts = [`ID: ${subjectData.Subject_ID}`];
      if (hoursText) parts.push(hoursText);
      //if (subjectData.Group_Names) parts.push(`${subjectData.Group_Names}`);
      subtitle = parts.join(' • ');
    } else if (subject === normalizedSelectedValue) {
      subtitle = 'Текущий предмет серии';
    }
    
    return {
      id: index,
      label: subject,
      value: subject,
      subtitle: subtitle
    };
  });

  const handleSelect = (item: PickerItem) => {
    const subjectData = findSubjectMatch(item.value, subjectsData);
    
    console.log('DEBUG SubjectPicker handleSelect:', {
      item,
      subjectData,
      hasSubjectId: subjectData?.Subject_ID
    });
    
    if (subjectData) {
      // Передаем предмет с информацией о часах и ID предмета
      onSelect(subjectData.Subject_Name, {
        lect: subjectData.Lect_Hours,
        sem: subjectData.Sem_Hours,
        lab: subjectData.Lab_Hours,
        pract: subjectData.Pract_Hours
      }, subjectData.Subject_ID);
    } else {
      // Передаем только название предмета (без ID для кастомного ввода)
      onSelect(item.value);
    }
  };

  const handleCustomInput = (value: string) => {
    // Для кастомного ввода ID предмета не передается
    onSelect(value);
  };

  return (
    <PickerBase
      isOpen={isOpen}
      onClose={onClose}
      title={loading ? "Загрузка предметов..." : "Выберите предмет"}
      items={items}
      onSelect={handleSelect}
      selectedValue={selectedValue}
      searchPlaceholder="Поиск предмета..."
      storageKey="subjectPickerModal"
      defaultSize={{ width: 600, height: 500 }}
      allowCustomInput={false}
      loading={loading}
      error={error}
    />
  );
}