'use client';

import { useEffect, useState } from 'react';
import PickerBase, { PickerItem } from './PickerBase';
import type { GroupData } from '@/lib/groups';
import { fetchGroupsBySubject } from '@/app/groups/groupActions';

interface GroupPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (group: string, groupData?: GroupData) => void;
  selectedValue?: string;
  groups?: string[]; // Опциональный - статичный список
  // Параметры для загрузки из БД
  facultyId?: number;  // NFirm
  subjectId?: number;  // PrK_Subject_Name
  yearEnter?: number;  // год набора
  planId?: number;     // PrK_Plan
  subPlanId?: number;  // FK_Sub_Plan
  numTerm?: number;    // семестр (1..12)
  onlyActive?: boolean; // только активные студенты
}

export default function GroupPicker({
  isOpen,
  onClose,
  onSelect,
  selectedValue,
  groups,
  facultyId,
  subjectId,
  yearEnter,
  planId,
  subPlanId,
  numTerm,
  onlyActive = true
}: GroupPickerProps) {
  const [dbGroups, setDbGroups] = useState<GroupData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');

  const emptyText = searchQueryDependsOnContext(planId, subPlanId, subjectId)
    ? 'По выбранному плану или подплану группы не найдены. Это отдельный источник данных: число студентов в подплане не гарантирует наличие записей Group_Stud.'
    : 'Ничего не найдено';

  // Загрузка групп из БД при изменении параметров
  useEffect(() => {
    if (!isOpen || !facultyId || (!subjectId && !planId)) {
      console.log('GroupPicker: пропуск загрузки', { isOpen, facultyId, subjectId, planId });
      return;
    }
    
    const loadGroups = async () => {
      setLoading(true);
      setError('');
      
      console.log('GroupPicker: запрос групп с параметрами:', {
        facultyId,
        subjectId,
        yearEnter,
        planId,
        subPlanId,
        numTerm,
        onlyActive
      });
      
      try {
        const result = await fetchGroupsBySubject(
          facultyId,
          subjectId,
          yearEnter,
          planId,
          subPlanId,
          numTerm,
          onlyActive
        );
        
        console.log('GroupPicker: результат загрузки:', {
          success: result.success,
          groupsCount: result.groups?.length || 0,
          error: result.error,
          groups: result.groups
        });
        
        if (result.success && result.groups) {
          console.log('GroupPicker: установлено групп:', result.groups.length);
          setDbGroups(result.groups);
        } else {
          console.error('GroupPicker: ошибка загрузки:', result.error);
          setError(result.error || 'Ошибка загрузки групп');
          setDbGroups([]);
        }
      } catch (err) {
        console.error('GroupPicker: исключение при загрузке:', err);
        setError('Ошибка соединения с базой данных');
        setDbGroups([]);
      } finally {
        setLoading(false);
      }
    };
    
    loadGroups();
  }, [isOpen, facultyId, subjectId, yearEnter, planId, subPlanId, numTerm, onlyActive]);

  // Определяем, какие группы использовать
  let groupsToUse: string[] = [];
  let groupsData: GroupData[] = [];
  
  if (groups) {
    // Используем переданный статичный список
    groupsToUse = groups;
  } else if (dbGroups.length > 0) {
    // Используем группы из БД
    groupsToUse = dbGroups.map(g => g.Group_Name);
    groupsData = dbGroups;
  }

  // Конвертируем строки в PickerItem формат с дополнительной информацией
  const items: PickerItem[] = groupsToUse.map((group, index) => {
    // Ищем данные группы из БД
    const groupData = groupsData.find(g => g.Group_Name === group);
    
    let subtitle = 'Группа';
    
    if (groupData) {
      // Формируем подробное описание из БД
      const parts = [];
      if (groupData.Sub_Plan_Name) parts.push(groupData.Sub_Plan_Name);
      if (groupData.Year_Enter) parts.push(`${groupData.Year_Enter} г.н.`);
      if (groupData.Num_Term) parts.push(`${groupData.Num_Term} сем.`);
      if (groupData.Active_Students) parts.push(`${groupData.Active_Students} студ.`);
      subtitle = parts.length > 0 ? parts.join(', ') : 'Группа';
    }
    
    // Используем индекс для гарантированной уникальности
    // Процедура может возвращать одну группу несколько раз для разных планов/семестров
    return {
      id: `group_${index}`,
      label: group,
      value: group,
      subtitle: subtitle
    };
  });

  const handleSelect = (item: PickerItem) => {
    // Находим данные группы по названию (value), а не по id
    const groupData = groupsData.find(g => g.Group_Name === item.value);
    onSelect(item.value, groupData);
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
      loading={loading}
      error={error}
      emptyText={emptyText}
    />
  );
}

function searchQueryDependsOnContext(planId?: number, subPlanId?: number, subjectId?: number): boolean {
  return Boolean(planId || subPlanId || subjectId)
}
