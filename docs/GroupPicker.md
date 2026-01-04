# GroupPicker - Компонент выбора групп студентов

## Описание

Компонент `GroupPicker` предоставляет интерфейс для выбора групп студентов. Поддерживает как статический список групп, так и динамическую загрузку из базы данных с использованием хранимой процедуры `am_GetGroupsBySubject`.

## Хранимая процедура

### am_GetGroupsBySubject

Процедура возвращает группы студентов для выбранного предмета с учетом различных фильтров.

**Параметры:**
- `@Nfirm` (INT, обязательный) - ID факультета (Firm.NFirm)
- `@Subject_ID` (INT, обязательный) - ID предмета (Subject_Name.PrK_Subject_Name)
- `@Year_Enter` (INT, опционально) - год набора
- `@Plan_ID` (INT, опционально) - ID учебного плана (Educ_Plan.PrK_Plan)
- `@Num_Term` (INT, опционально) - семестр (1..12)
- `@OnlyActive` (BIT, по умолчанию 1) - только группы с активными студентами

**Возвращаемые поля:**
- `Plan_ID` - ID учебного плана
- `Plan_Name` - название учебного плана
- `Sub_Plan_ID` - ID образовательной программы
- `Sub_Plan_Name` - название образовательной программы
- `Group_ID` - ID группы
- `Group_Name` - название группы
- `Year_Enter` - год набора
- `Num_Term` - семестр
- `Active_Students` - количество активных студентов

## Использование компонента

### Базовое использование (динамическая загрузка из БД)

```tsx
import { useState } from 'react';
import GroupPicker from '@/components/modals/GroupPicker';

function MyComponent() {
  const [groupPickerOpen, setGroupPickerOpen] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState('');

  return (
    <>
      <button onClick={() => setGroupPickerOpen(true)}>
        Выбрать группу
      </button>

      <GroupPicker
        isOpen={groupPickerOpen}
        onClose={() => setGroupPickerOpen(false)}
        onSelect={(group, groupData) => {
          setSelectedGroup(group);
          if (groupData) {
            console.log('ID группы:', groupData.Group_ID);
            console.log('План:', groupData.Plan_Name);
            console.log('Программа:', groupData.Sub_Plan_Name);
            console.log('Год набора:', groupData.Year_Enter);
            console.log('Активных студентов:', groupData.Active_Students);
          }
          setGroupPickerOpen(false);
        }}
        selectedValue={selectedGroup}
        facultyId={1}
        subjectId={123}
      />
    </>
  );
}
```

### С дополнительными фильтрами

```tsx
<GroupPicker
  isOpen={groupPickerOpen}
  onClose={() => setGroupPickerOpen(false)}
  onSelect={(group, groupData) => {
    console.log('Выбранная группа:', group);
    setGroupPickerOpen(false);
  }}
  selectedValue={selectedGroup}
  facultyId={1}        // обязательный
  subjectId={123}      // обязательный
  yearEnter={2023}     // опционально - фильтр по году набора
  planId={5}           // опционально - фильтр по плану
  numTerm={1}          // опционально - фильтр по семестру
  onlyActive={true}    // опционально - только активные студенты (по умолчанию true)
/>
```

### Статический список групп

```tsx
<GroupPicker
  isOpen={groupPickerOpen}
  onClose={() => setGroupPickerOpen(false)}
  onSelect={(group) => {
    setSelectedGroup(group);
    setGroupPickerOpen(false);
  }}
  selectedValue={selectedGroup}
  groups={['Г1-1', 'Г1-2', 'Г2-1', 'Г2-2']}
/>
```

### Без параметров (дефолтный список)

```tsx
<GroupPicker
  isOpen={groupPickerOpen}
  onClose={() => setGroupPickerOpen(false)}
  onSelect={(group) => {
    setSelectedGroup(group);
    setGroupPickerOpen(false);
  }}
  selectedValue={selectedGroup}
/>
```

## Props

| Prop | Тип | Обязательный | Описание |
|------|-----|--------------|----------|
| `isOpen` | `boolean` | Да | Открыто ли модальное окно |
| `onClose` | `() => void` | Да | Callback при закрытии |
| `onSelect` | `(group: string, groupData?: GroupData) => void` | Да | Callback при выборе группы |
| `selectedValue` | `string` | Нет | Текущее выбранное значение |
| `groups` | `string[]` | Нет | Статический список групп |
| `facultyId` | `number` | Нет* | ID факультета для загрузки из БД |
| `subjectId` | `number` | Нет* | ID предмета для загрузки из БД |
| `yearEnter` | `number` | Нет | Фильтр по году набора |
| `planId` | `number` | Нет | Фильтр по учебному плану |
| `numTerm` | `number` | Нет | Фильтр по семестру (1..12) |
| `onlyActive` | `boolean` | Нет | Только активные студенты (по умолчанию true) |

*`facultyId` и `subjectId` обязательны для загрузки из БД

## Server Actions

Для использования в server components доступна функция:

```typescript
import { fetchGroupsBySubject } from '@/app/groups/groupActions';

const result = await fetchGroupsBySubject(
  1,      // facultyId
  123,    // subjectId
  2023,   // yearEnter (optional)
  5,      // planId (optional)
  1,      // numTerm (optional)
  true    // onlyActive (optional)
);

if (result.success && result.groups) {
  console.log('Группы:', result.groups);
} else {
  console.error('Ошибка:', result.error);
}
```

## Библиотека groups.ts

Низкоуровневая функция для прямой работы с БД:

```typescript
import { getGroupsBySubject } from '@/lib/groups';

const result = await getGroupsBySubject({
  facultyId: 1,
  subjectId: 123,
  yearEnter: 2023,
  planId: 5,
  numTerm: 1,
  onlyActive: true
});
```

## Типы данных

```typescript
interface GroupData {
  Plan_ID: number;
  Plan_Name: string;
  Sub_Plan_ID: number;
  Sub_Plan_Name: string;
  Group_ID: number;
  Group_Name: string;
  Year_Enter: number;
  Num_Term: number;
  Active_Students: number;
}
```

## Примеры сценариев использования

### 1. Выбор группы для назначения занятия

```tsx
// При выборе предмета загружаем группы для этого предмета
const handleSubjectSelect = (subjectId: number) => {
  setSelectedSubjectId(subjectId);
  setGroupPickerOpen(true);
};

<GroupPicker
  isOpen={groupPickerOpen}
  facultyId={currentFacultyId}
  subjectId={selectedSubjectId}
  numTerm={currentSemester}
  onSelect={(group, groupData) => {
    // Используем groupData для создания занятия
    createLesson({
      subject: selectedSubjectId,
      group: group,
      groupId: groupData?.Group_ID,
      students: groupData?.Active_Students
    });
  }}
/>
```

### 2. Фильтрация по году набора и плану

```tsx
<GroupPicker
  facultyId={facultyId}
  subjectId={subjectId}
  yearEnter={2023}
  planId={selectedPlanId}
  onSelect={(group, groupData) => {
    console.log(`Группа ${group}, программа: ${groupData?.Sub_Plan_Name}`);
  }}
/>
```

## SQL скрипт

Скрипт создания процедуры находится в файле `/sql/am_GetGroupsBySubject.sql`
