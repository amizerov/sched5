'use client';

import { useState, useEffect, useRef } from 'react';
import SubjectPicker from './SubjectPicker';
import PrepodPicker from './PrepodPicker';
import RoomPicker from './RoomPicker';
import GroupPicker from './GroupPicker';
import Alert from '@/components/Alert';

export interface LessonData {
  date: string;
  startTime: string;
  endTime: string;
  subject: string;
  lessonType: string;
  prepods: string[];
  auditoriya: string;
  groups: string[];
  hours?: number; // Часы для текущего типа занятия
  hoursData?: { // Информация о часах по всем типам
    lect: number;
    sem: number;
    lab: number;
    pract: number;
  };
}

export interface LessonPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (lessonData: LessonData) => void;
  onDelete?: (lessonId: string) => void; // Добавляем колбэк для удаления
  editingLesson?: LessonData & { id: string } | null;
  // Параметры для загрузки предметов из БД
  facultyId?: number;  // Изменено на ID факультета
  course?: string;
  studyYear?: string;
  semester?: string;
}

export interface WindowState {
  x: number;
  y: number;
  width: number;
  height: number;
}

const DEFAULT_STATE: WindowState = {
  x: 150,
  y: 150,
  width: 600,
  height: 650
};

export default function LessonPicker({
  isOpen,
  onClose,
  onSubmit,
  onDelete,
  editingLesson,
  facultyId,
  course,
  studyYear,
  semester
}: LessonPickerProps) {
  const [windowState, setWindowState] = useState<WindowState>(DEFAULT_STATE);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const [isInitialized, setIsInitialized] = useState(false);
  const [deleteAlert, setDeleteAlert] = useState(false);
  
  const [formData, setFormData] = useState<LessonData>(() => ({
    date: editingLesson?.date || new Date().toISOString().split('T')[0],
    startTime: editingLesson?.startTime || '08:30',
    endTime: editingLesson?.endTime || '10:00',
    subject: editingLesson?.subject || '',
    lessonType: editingLesson?.lessonType || 'Лекция',
    prepods: editingLesson?.prepods || [],
    auditoriya: editingLesson?.auditoriya || '',
    groups: editingLesson?.groups || [],
    hours: editingLesson?.hours || 0,
    hoursData: editingLesson?.hoursData || { lect: 0, sem: 0, lab: 0, pract: 0 }
  }));
  
  const [isSubjectPickerOpen, setIsSubjectPickerOpen] = useState(false);
  const [isPrepodPickerOpen, setIsPrepodPickerOpen] = useState(false);
  const [isRoomPickerOpen, setIsRoomPickerOpen] = useState(false);
  const [isGroupPickerOpen, setIsGroupPickerOpen] = useState(false);

  const modalRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);

  const storageKey = 'lessonPicker';

  // Загружаем сохраненное состояние окна
  useEffect(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setWindowState({ ...DEFAULT_STATE, ...parsed });
      } catch (e) {
        console.error('Ошибка загрузки состояния окна:', e);
        setWindowState(DEFAULT_STATE);
      }
    } else {
      setWindowState(DEFAULT_STATE);
    }
    setIsInitialized(true);
  }, []);

  // Сохраняем состояние окна
  useEffect(() => {
    if (!isInitialized) return;
    
    const timeoutId = setTimeout(() => {
      localStorage.setItem(storageKey, JSON.stringify(windowState));
    }, 100);
    
    return () => clearTimeout(timeoutId);
  }, [windowState]);

  // Обновляем formData при изменении editingLesson
  useEffect(() => {
    if (editingLesson) {
      setFormData({
        date: editingLesson.date,
        startTime: editingLesson.startTime,
        endTime: editingLesson.endTime,
        subject: editingLesson.subject,
        lessonType: editingLesson.lessonType,
        prepods: editingLesson.prepods,
        auditoriya: editingLesson.auditoriya,
        groups: editingLesson.groups || [],
        hours: editingLesson.hours || 0,
        hoursData: editingLesson.hoursData || { lect: 0, sem: 0, lab: 0, pract: 0 }
      });
    } else {
      setFormData({
        date: new Date().toISOString().split('T')[0],
        startTime: '08:30',
        endTime: '10:00',
        subject: '',
        lessonType: 'Лекция',
        prepods: [],
        auditoriya: '',
        groups: [],
        hours: 0,
        hoursData: { lect: 0, sem: 0, lab: 0, pract: 0 }
      });
    }
  }, [editingLesson]);

  const handleSubmit = () => {
    if (formData.date && formData.subject && formData.startTime && formData.endTime) {
      onSubmit(formData);
      onClose();
    }
  };

  const handleDeleteClick = () => {
    setDeleteAlert(true);
  };

  const confirmDelete = () => {
    if (editingLesson && onDelete) {
      onDelete(editingLesson.id);
    }
    setDeleteAlert(false);
    onClose();
  };

  const cancelDelete = () => {
    setDeleteAlert(false);
  };

  const handleInputChange = (field: keyof LessonData, value: any) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const removePrepod = (prepod: string) => {
    setFormData(prev => ({
      ...prev,
      prepods: prev.prepods.filter(p => p !== prepod)
    }));
  };

  const removeGroup = (group: string) => {
    setFormData(prev => ({
      ...prev,
      groups: prev.groups.filter(g => g !== group)
    }));
  };

  // Функция для получения часов по типу занятия
  const getHoursForLessonType = (lessonType: string, hoursData?: { lect: number; sem: number; lab: number; pract: number }): number => {
    if (!hoursData) return 0;
    
    switch (lessonType) {
      case 'Лекция':
        return hoursData.lect;
      case 'Семинар':
        return hoursData.sem;
      case 'Лабораторная работа':
        return hoursData.lab;
      case 'Практикум':
        return hoursData.pract;
      default:
        return 0;
    }
  };

  // Обновление часов при изменении типа занятия
  const updateHoursForLessonType = (lessonType: string) => {
    const hours = getHoursForLessonType(lessonType, formData.hoursData);
    setFormData(prev => ({
      ...prev,
      lessonType,
      hours
    }));
  };

  const selectSubject = (subject: string, hours?: { lect: number; sem: number; lab: number; pract: number }) => {
    const currentHours = hours ? getHoursForLessonType(formData.lessonType, hours) : 0;
    
    setFormData(prev => ({
      ...prev,
      subject: subject,
      hoursData: hours || { lect: 0, sem: 0, lab: 0, pract: 0 },
      hours: currentHours
    }));
    setIsSubjectPickerOpen(false);
  };

  const selectPrepod = (prepod: string) => {
    if (!formData.prepods.includes(prepod)) {
      setFormData(prev => ({
        ...prev,
        prepods: [...prev.prepods, prepod]
      }));
    }
    setIsPrepodPickerOpen(false);
  };

  const selectRoom = (room: { value: string }) => {
    setFormData(prev => ({
      ...prev,
      auditoriya: room.value
    }));
    setIsRoomPickerOpen(false);
  };

  const selectGroup = (group: string) => {
    if (!formData.groups.includes(group)) {
      setFormData(prev => ({
        ...prev,
        groups: [...prev.groups, group]
      }));
    }
    setIsGroupPickerOpen(false);
  };

  // Обработчики мыши для перетаскивания
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.target === headerRef.current || headerRef.current?.contains(e.target as Node)) {
      setIsDragging(true);
      setDragStart({
        x: e.clientX - windowState.x,
        y: e.clientY - windowState.y
      });
    }
  };

  const handleResizeMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsResizing(true);
    setResizeStart({
      x: e.clientX,
      y: e.clientY,
      width: windowState.width,
      height: windowState.height
    });
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        const newX = Math.max(0, Math.min(window.innerWidth - windowState.width, e.clientX - dragStart.x));
        const newY = Math.max(0, Math.min(window.innerHeight - windowState.height, e.clientY - dragStart.y));
        
        setWindowState(prev => ({
          ...prev,
          x: newX,
          y: newY
        }));
      }
      
      if (isResizing) {
        const deltaX = e.clientX - resizeStart.x;
        const deltaY = e.clientY - resizeStart.y;
        
        const newWidth = Math.max(500, Math.min(window.innerWidth - windowState.x, resizeStart.width + deltaX));
        const newHeight = Math.max(400, Math.min(window.innerHeight - windowState.y, resizeStart.height + deltaY));
        
        setWindowState(prev => ({
          ...prev,
          width: newWidth,
          height: newHeight
        }));
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      setIsResizing(false);
    };

    if (isDragging || isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, isResizing, dragStart, resizeStart, windowState.x, windowState.y, windowState.width, windowState.height]);

  // Закрытие по Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center">
      {/* Прозрачный backdrop */}
      <div 
        className="absolute inset-0"
        onClick={onClose}
      />
      
      <div
        ref={modalRef}
        className="bg-white rounded-lg shadow-xl border border-gray-200 flex flex-col select-none relative z-10"
        style={{
          position: 'absolute',
          left: windowState.x,
          top: windowState.y,
          width: windowState.width,
          height: windowState.height,
          minWidth: 500,
          minHeight: 400
        }}
        onMouseDown={handleMouseDown}
      >
        {/* Заголовок окна */}
        <div 
          ref={headerRef}
          className="px-4 py-3 bg-gray-100 border-b border-gray-200 rounded-t-lg cursor-move flex justify-between items-center"
        >
          <h3 className="text-lg font-medium text-gray-800">
            {editingLesson ? 'Редактировать занятие' : 'Добавить занятие'}
          </h3>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-xl font-bold w-6 h-6 flex items-center justify-center cursor-pointer hover:bg-gray-200"
            type="button"
          >
            ×
          </button>
        </div>

        {/* Содержимое формы */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="space-y-4">
            {/* Дата и время занятия */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Дата занятия
                </label>
                <input
                  type="date"
                  value={formData.date}
                  onChange={(e) => handleInputChange('date', e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Время начала
                </label>
                <input
                  type="time"
                  value={formData.startTime}
                  onChange={(e) => handleInputChange('startTime', e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Время окончания
                </label>
                <input
                  type="time"
                  value={formData.endTime}
                  onChange={(e) => handleInputChange('endTime', e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Предмет, тип занятия и часы */}
            <div className="grid grid-cols-6 gap-3">
              <div className="col-span-3">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Предмет
                </label>
                <button
                  type="button"
                  onClick={() => setIsSubjectPickerOpen(true)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-left bg-white hover:bg-gray-50 cursor-pointer"
                >
                  {formData.subject || 'Выберите предмет'}
                </button>
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Тип занятия
                </label>
                <select
                  value={formData.lessonType}
                  onChange={(e) => updateHoursForLessonType(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="Лекция">
                    Лекция {formData.hoursData ? `(${formData.hoursData.lect}ч)` : ''}
                  </option>
                  <option value="Семинар">
                    Семинар {formData.hoursData ? `(${formData.hoursData.sem}ч)` : ''}
                  </option>
                  <option value="Практикум">
                    Практикум {formData.hoursData ? `(${formData.hoursData.pract}ч)` : ''}
                  </option>
                  <option value="Лабораторная работа">
                    Лабораторная работа {formData.hoursData ? `(${formData.hoursData.lab}ч)` : ''}
                  </option>
                  <option value="Зачет">
                    Зачет
                  </option>
                  <option value="Экзамен">
                    Экзамен
                  </option>
                  <option value="Консультация">
                    Консультация
                  </option>
                </select>
              </div>
              <div className="col-span-1">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Часов
                </label>
                <input
                  type="number"
                  value={formData.hours || 0}
                  readOnly
                  className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600 text-center"
                  title={`Часов на ${formData.lessonType.toLowerCase()}`}
                />
              </div>
            </div>

            {/* Преподаватели */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Преподаватели
              </label>
              <div className="flex gap-1">
                <div className="flex-1 min-h-[38px] px-2 py-1.5 border border-gray-300 rounded-md focus-within:ring-2 focus-within:ring-blue-500 bg-gray-50 flex flex-wrap items-center gap-1">
                  {formData.prepods.map((prepod, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-800"
                    >
                      {prepod}
                      <button
                        type="button"
                        onClick={() => removePrepod(prepod)}
                        className="ml-2 text-gray-600 hover:text-gray-800 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {formData.prepods.length === 0 && (
                    <span className="text-sm text-gray-500">Выберите преподавателя</span>
                  )}
                  <input
                    type="text"
                    className="flex-1 min-w-[120px] bg-transparent border-none outline-none text-sm"
                    readOnly
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsPrepodPickerOpen(true)}
                  className="px-3 py-1.5 bg-gray-500 text-white rounded-md hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-500 text-sm cursor-pointer"
                  title="Выбрать из списка"
                >
                  📋
                </button>
              </div>
            </div>

            {/* Группы */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Группы
              </label>
              <div className="flex gap-1">
                <div className="flex-1 min-h-[38px] px-2 py-1.5 border border-gray-300 rounded-md focus-within:ring-2 focus-within:ring-blue-500 bg-gray-50 flex flex-wrap items-center gap-1">
                  {formData.groups.map((group, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-800"
                    >
                      {group}
                      <button
                        type="button"
                        onClick={() => removeGroup(group)}
                        className="ml-2 text-blue-600 hover:text-blue-800 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {formData.groups.length === 0 && (
                    <span className="text-sm text-gray-500">Выберите группу</span>
                  )}
                  <input
                    type="text"
                    className="flex-1 min-w-[120px] bg-transparent border-none outline-none text-sm"
                    readOnly
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsGroupPickerOpen(true)}
                  className="px-3 py-1.5 bg-blue-500 text-white rounded-md hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer"
                  title="Выбрать из списка"
                >
                  👥
                </button>
              </div>
            </div>

            {/* Аудитория */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Аудитория
              </label>
              <button
                type="button"
                onClick={() => setIsRoomPickerOpen(true)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-left bg-white hover:bg-gray-50 cursor-pointer"
              >
                {formData.auditoriya || 'Выберите аудиторию'}
              </button>
            </div>
          </div>
        </div>

        {/* Кнопки внизу */}
        <div className="px-4 py-3 bg-gray-50 border-t border-gray-200 rounded-b-lg flex justify-between gap-2">
          <div className="flex">
            {editingLesson && onDelete && (
              <button
                type="button"
                onClick={handleDeleteClick}
                className="px-4 py-2 text-sm text-white bg-red-600 rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 cursor-pointer"
              >
                Удалить
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-500 cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!formData.date || !formData.subject || !formData.startTime || !formData.endTime}
              className="px-4 py-2 text-sm text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {editingLesson ? 'Обновить' : 'Добавить'}
            </button>
          </div>
        </div>

        {/* Статусная строка */}
        <div className="px-4 py-2 bg-gray-50 border-t border-gray-200 text-xs text-gray-600 flex justify-between rounded-b-lg">
          <span>
            {formData.subject 
              ? `${formData.subject} • ${formData.lessonType} • ${formData.hours}ч`
              : 'Занятие: не указано'
            }
          </span>
          <span>{windowState.width}×{windowState.height}</span>
        </div>

        {/* Резайзер */}
        <div
          className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize opacity-50 hover:opacity-100"
          onMouseDown={handleResizeMouseDown}
        >
          <svg className="w-4 h-4 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
            <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/>
            <path d="M6 6L4.59 7.41 9.17 12l-4.58 4.59L6 18l6-6z"/>
          </svg>
        </div>
      </div>

      {/* SubjectPicker */}
      <SubjectPicker
        isOpen={isSubjectPickerOpen}
        onClose={() => setIsSubjectPickerOpen(false)}
        onSelect={(subject, hours) => {
          selectSubject(subject, hours);
        }}
        facultyId={facultyId}
        course={course}
        studyYear={studyYear}
        semester={semester}
      />

      {/* PrepodPicker */}
      <PrepodPicker
        isOpen={isPrepodPickerOpen}
        onClose={() => setIsPrepodPickerOpen(false)}
        onSelect={(prepod) => {
          selectPrepod(prepod);
          setIsPrepodPickerOpen(false);
        }}
      />

      {/* RoomPicker */}
      <RoomPicker
        isOpen={isRoomPickerOpen}
        onClose={() => setIsRoomPickerOpen(false)}
        onSelect={(room) => {
          selectRoom(room);
          setIsRoomPickerOpen(false);
        }}
      />

      {/* GroupPicker */}
      <GroupPicker
        isOpen={isGroupPickerOpen}
        onClose={() => setIsGroupPickerOpen(false)}
        onSelect={(group) => {
          selectGroup(group);
          setIsGroupPickerOpen(false);
        }}
      />

      {/* Alert для подтверждения удаления */}
      <Alert
        isOpen={deleteAlert}
        title="Удаление занятия"
        message={`Вы действительно хотите удалить занятие "${formData.subject}" (${new Date(formData.date).toLocaleDateString('ru-RU')}, ${formData.startTime})? Это действие нельзя отменить.`}
        type="danger"
        confirmText="Удалить"
        cancelText="Отмена"
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}