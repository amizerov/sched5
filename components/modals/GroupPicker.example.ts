/**
 * Пример использования GroupPicker с процедурой am_GetGroupsBySubject
 * 
 * Использование в компоненте:
 * 
 * import GroupPicker from '@/components/modals/GroupPicker';
 * 
 * // ... в вашем компоненте:
 * 
 * const [groupPickerOpen, setGroupPickerOpen] = useState(false);
 * const [selectedGroup, setSelectedGroup] = useState('');
 * 
 * // Параметры для фильтрации групп
 * const facultyId = 1;        // ID факультета
 * const subjectId = 123;      // ID предмета (из Subject_Name.PrK_Subject_Name)
 * const yearEnter = 2023;     // год набора (опционально)
 * const planId = 5;           // ID плана (опционально)
 * const numTerm = 1;          // семестр 1-12 (опционально)
 * 
 * <GroupPicker
 *   isOpen={groupPickerOpen}
 *   onClose={() => setGroupPickerOpen(false)}
 *   onSelect={(group, groupData) => {
 *     setSelectedGroup(group);
 *     console.log('Выбранная группа:', group);
 *     if (groupData) {
 *       console.log('План:', groupData.Plan_Name);
 *       console.log('Программа:', groupData.Sub_Plan_Name);
 *       console.log('Год набора:', groupData.Year_Enter);
 *       console.log('Семестр:', groupData.Num_Term);
 *       console.log('Активных студентов:', groupData.Active_Students);
 *     }
 *     setGroupPickerOpen(false);
 *   }}
 *   selectedValue={selectedGroup}
 *   facultyId={facultyId}
 *   subjectId={subjectId}
 *   yearEnter={yearEnter}      // опционально
 *   planId={planId}            // опционально
 *   numTerm={numTerm}          // опционально
 *   onlyActive={true}          // true = только с активными студентами
 * />
 * 
 * 
 * Варианты использования:
 * 
 * 1. Только обязательные параметры (факультет + предмет):
 *    <GroupPicker facultyId={1} subjectId={123} ... />
 * 
 * 2. С фильтром по году набора:
 *    <GroupPicker facultyId={1} subjectId={123} yearEnter={2023} ... />
 * 
 * 3. С фильтром по плану:
 *    <GroupPicker facultyId={1} subjectId={123} planId={5} ... />
 * 
 * 4. С фильтром по семестру:
 *    <GroupPicker facultyId={1} subjectId={123} numTerm={1} ... />
 * 
 * 5. Все параметры:
 *    <GroupPicker 
 *      facultyId={1} 
 *      subjectId={123} 
 *      yearEnter={2023} 
 *      planId={5} 
 *      numTerm={1}
 *      onlyActive={true}
 *      ... 
 *    />
 * 
 * 6. Без параметров БД (статичный список):
 *    <GroupPicker groups={['Г1-1', 'Г1-2', 'Г2-1']} ... />
 * 
 * 7. Без параметров (дефолтный список):
 *    <GroupPicker ... />
 */

export {};
