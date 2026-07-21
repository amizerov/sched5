'use client';

import { useEffect, useState } from 'react';
import PrepodPicker from './PrepodPicker';
import RoomPicker from './RoomPicker';
import Alert from '@/components/Alert';
import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCPanelClassName,
  oneCWindowClassName,
  ResizeHandles,
  useWindowChrome
} from './windowChrome';

export interface LessonData {
  date: string;
  startTime: string;
  endTime: string;
  subject: string;
  lessonType: string;
  prepods: string[];
  auditoriya: string;
  roomId?: number | null;
  groups: string[];
}

export interface LessonPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (lessonData: LessonData) => void;
  onDelete?: (lessonId: string) => void; // Добавляем колбэк для удаления
  editingLesson?: LessonData & { id: string } | null;
  fixedSubject?: string;
  subjectId?: number | null;
  classTypeId?: number | null;
  fixedLessonType?: string;
  fixedGroups?: string[];
  fixedAudienceLabel?: string;
  // Параметры для загрузки предметов из БД
  facultyId?: number;  // Изменено на ID факультета
  course?: string;
  studyYear?: string;
  semester?: string;
  typeBusinessId?: number; // Тип бизнеса (1 - бакалавр, 2 - магистр, 3 - специалист)
  formEducId?: number;
  subPlanId?: number;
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
  height: 590
};

export default function LessonPicker({
  isOpen,
  onClose,
  onSubmit,
  onDelete,
  editingLesson,
  fixedSubject,
  subjectId,
  classTypeId,
  fixedLessonType,
  fixedGroups,
  fixedAudienceLabel,
  facultyId,
  course,
  studyYear,
  semester,
  typeBusinessId = 1,
  formEducId,
  subPlanId
}: LessonPickerProps) {
  const { windowState, windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: DEFAULT_STATE,
    minWidth: 500,
    minHeight: 350,
    storageKey: 'lessonPicker'
  });
  const [deleteAlert, setDeleteAlert] = useState(false);
  
  const [formData, setFormData] = useState<LessonData>(() => ({
    date: editingLesson?.date || new Date().toISOString().split('T')[0],
    startTime: editingLesson?.startTime || '08:30',
    endTime: editingLesson?.endTime || '10:00',
    subject: editingLesson?.subject || fixedSubject || '',
    lessonType: editingLesson?.lessonType || fixedLessonType || 'Лекция',
    prepods: editingLesson?.prepods || [],
    auditoriya: editingLesson?.auditoriya || '',
    roomId: editingLesson?.roomId ?? null,
    groups: editingLesson?.groups || fixedGroups || []
  }));
  
  const [isPrepodPickerOpen, setIsPrepodPickerOpen] = useState(false);
  const [isRoomPickerOpen, setIsRoomPickerOpen] = useState(false);

  // Обновляем formData при изменении editingLesson
  useEffect(() => {
    if (editingLesson) {
      setFormData({
        date: editingLesson.date,
        startTime: editingLesson.startTime,
        endTime: editingLesson.endTime,
        subject: fixedSubject || editingLesson.subject,
        lessonType: fixedLessonType || editingLesson.lessonType,
        prepods: editingLesson.prepods,
        auditoriya: editingLesson.auditoriya,
        roomId: editingLesson.roomId ?? null,
        groups: editingLesson.groups?.length ? editingLesson.groups : (fixedGroups || [])
      });
    } else {
      setFormData({
        date: new Date().toISOString().split('T')[0],
        startTime: '08:30',
        endTime: '10:00',
        subject: fixedSubject || '',
        lessonType: fixedLessonType || 'Лекция',
        prepods: [],
        auditoriya: '',
        roomId: null,
        groups: fixedGroups || []
      });
    }
  }, [editingLesson, fixedGroups, fixedLessonType, fixedSubject]);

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

  const selectPrepod = (prepod: string, prepodId?: number) => {
    if (!formData.prepods.includes(prepod)) {
      setFormData(prev => ({
        ...prev,
        prepods: [...prev.prepods, prepod]
      }));
    }
    setIsPrepodPickerOpen(false);
  };

  const selectRoom = (room: { id?: string | number; value: string }) => {
    const roomId = room.id == null ? NaN : Number(room.id)
    setFormData(prev => ({
      ...prev,
      auditoriya: room.value,
      roomId: Number.isFinite(roomId) && roomId > 0 ? roomId : null
    }));
    setIsRoomPickerOpen(false);
  };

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
        className={`${oneCWindowClassName} relative z-10 flex flex-col select-none`}
        style={windowStyle}
      >
        {/* Заголовок окна */}
        <div 
          className={`${oneCHeaderClassName} flex items-center justify-between`}
          onMouseDown={handleHeaderMouseDown}
        >
          <h3 className="text-lg font-semibold text-[#111827]">
            {editingLesson ? 'Редактировать занятие' : 'Добавить занятие'}
          </h3>
          <button
            onClick={onClose}
            className="flex h-7 w-7 cursor-pointer items-center justify-center text-xl font-bold text-[#475569] hover:bg-[#ece7cf] hover:text-[#111827]"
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

            {/* Предмет и тип занятия */}
            <div className="grid grid-cols-5 gap-3">
              <div className="col-span-3">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Предмет
                </label>
                <div className={`${oneCPanelClassName} w-full rounded-sm px-3 py-2 text-gray-700`}>
                  {formData.subject || 'Предмет серии не задан'}
                </div>
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Тип занятия
                </label>
                <div className={`${oneCPanelClassName} w-full rounded-sm px-3 py-2 text-gray-700`}>
                  {formData.lessonType || 'Тип занятия серии не задан'}
                </div>
              </div>
            </div>

            {/* Преподаватели */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Преподаватели
              </label>
              <div className="flex gap-1">
                <div className={`${oneCPanelClassName} flex min-h-[38px] flex-1 flex-wrap items-center gap-1 rounded-sm px-2 py-1.5 focus-within:ring-1 focus-within:ring-[#f3d36b]`}>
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

            {/* Состав слушателей */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Состав слушателей
              </label>
              <div className={`${oneCPanelClassName} flex min-h-[38px] flex-wrap items-center gap-1 rounded-sm px-2 py-1.5`}>
                {fixedAudienceLabel ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-800">
                    {fixedAudienceLabel}
                  </span>
                ) : formData.groups.map((group, index) => (
                  <span
                    key={index}
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-800"
                  >
                    {group}
                  </span>
                ))}
                {!fixedAudienceLabel && formData.groups.length === 0 && (
                  <span className="text-sm text-gray-500">Состав слушателей не задан</span>
                )}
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
        <div className={`${oneCFooterClassName} flex justify-between gap-2 px-4 py-3`}>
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
        <div className={`${oneCFooterClassName} flex justify-between px-4 py-2 text-xs text-gray-600`}>
          <span>
            {formData.subject 
              ? `${formData.subject} • ${formData.lessonType}`
              : 'Занятие: не указано'
            }
          </span>
          <span>{windowState.width}×{windowState.height}</span>
        </div>

        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
      </div>

      {/* PrepodPicker */}
      <PrepodPicker
        isOpen={isPrepodPickerOpen}
        onClose={() => setIsPrepodPickerOpen(false)}
        onSelect={(prepod, prepodId) => {
          selectPrepod(prepod, prepodId);
          setIsPrepodPickerOpen(false);
        }}
        facultyId={facultyId || 1}
        subjectName={formData.subject}
        subjectId={subjectId}
        classTypeId={classTypeId}
      />

      {/* RoomPicker */}
      <RoomPicker
        isOpen={isRoomPickerOpen}
        onClose={() => setIsRoomPickerOpen(false)}
        onSelect={(room) => {
          selectRoom(room);
          setIsRoomPickerOpen(false);
        }}
        facultyId={facultyId}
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
