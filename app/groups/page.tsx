'use client';

import { useState, useEffect } from 'react';
import { getFaculties, getGroups, type Faculty, type GroupData } from './actions';
import SelectFacultyModal from '@/components/modals/FacultyPicker';
import TableGroups from './TableGroups';

export default function GroupsPage() {
  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const [selectedFac, setSelectedFac] = useState<number | null>(null);
  const [selectedFacName, setSelectedFacName] = useState<string>('Выберите факультет');
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [showModal, setShowModal] = useState<boolean>(false);
  const [groups, setGroups] = useState<GroupData[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // Генерируем массив годов (5 лет назад от текущего)
  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  // Загружаем факультеты при монтировании компонента
  useEffect(() => {
    const loadFaculties = async () => {
      console.log('Загрузка факультетов...');
      try {
        const facultiesData = await getFaculties();
        console.log('Получено факультетов:', facultiesData.length, facultiesData);
        setFaculties(facultiesData);
      } catch (error) {
        console.error('Ошибка загрузки факультетов:', error);
      }
    };
    loadFaculties();
  }, []);

  // Загружаем группы при изменении факультета или года
  useEffect(() => {
    if (selectedFac !== null) {
      const loadGroups = async () => {
        setLoading(true);
        try {
          const groupsData = await getGroups(selectedFac, year);
          setGroups(groupsData);
        } catch (error) {
          console.error('Ошибка загрузки групп:', error);
          setGroups([]);
        } finally {
          setLoading(false);
        }
      };
      loadGroups();
    }
  }, [selectedFac, year]);

  const handleFacultySelect = (faculty: Faculty) => {
    setSelectedFac(faculty.Nfirm);
    setSelectedFacName(faculty.Firm_Name);
    setShowModal(false);
  };

  return (
    <div className="container mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6">Группы студентов</h1>
      
      {/* Панель управления */}
      <div className="mb-6 flex gap-4 items-center">
        {/* Кнопка выбора факультета */}
        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors cursor-pointer"
        >
          {selectedFacName}
        </button>

        {/* Комбобокс года */}
        <label htmlFor="year-select" className="text-sm font-medium text-gray-700">Год поступления:</label>
        <select
          id="year-select"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>

      {/* Модальное окно выбора факультета */}
      <SelectFacultyModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        faculties={faculties}
        onSelect={handleFacultySelect}
        selectedFacName={selectedFacName}
      />

      {/* Таблица групп */}
      <TableGroups
        groups={groups}
        loading={loading}
        selectedFac={selectedFac}
      />
    </div>
  );
}