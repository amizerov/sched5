'use client';

import { useEffect, useState } from 'react';
import { CircleHelp } from 'lucide-react';
import PrepodPicker from './PrepodPicker';
import RoomPicker from './RoomPicker';
import AudiencePicker from './AudiencePicker';
import HelpDocumentDialog from './HelpDocumentDialog';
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
  audienceIds?: number[];
  comment?: string | null;
  lockMask?: number;
}

export interface LessonPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (lessonData: LessonData) => void | {
    success: boolean;
    errors?: string[];
  } | Promise<void | {
    success: boolean;
    errors?: string[];
  }>;
  onDelete?: (lessonId: string) => void; // Добавляем колбэк для удаления
  editingLesson?: LessonData & { id: string } | null;
  fixedSubject?: string;
  subjectId?: number | null;
  classTypeId?: number | null;
  fixedLessonType?: string;
  fixedGroups?: string[];
  // Параметры для загрузки предметов из БД
  facultyId?: number;  // Изменено на ID факультета
  course?: string;
  studyYear?: string;
  semester?: string;
  typeBusinessId?: number; // Тип бизнеса (1 - бакалавр, 2 - магистр, 3 - специалист)
  formEducId?: number;
  subPlanId?: number;
  planId?: number | null;
  timetableId?: number | null;
  yearEnter?: number | null;
  numTerm?: number | null;
  fixedAudienceIds?: number[];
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
  facultyId,
  course,
  studyYear,
  semester,
  typeBusinessId = 1,
  formEducId,
  subPlanId,
  planId,
  timetableId,
  yearEnter,
  numTerm,
  fixedAudienceIds
}: LessonPickerProps) {
  const { windowState, windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: DEFAULT_STATE,
    minWidth: 500,
    minHeight: 350,
    storageKey: 'lessonPicker'
  });
  const [deleteAlert, setDeleteAlert] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionErrors, setSubmissionErrors] = useState<string[]>([]);
  
  const [formData, setFormData] = useState<LessonData>(() => ({
    date: editingLesson?.date || new Date().toISOString().split('T')[0],
    startTime: editingLesson?.startTime || '08:30',
    endTime: editingLesson?.endTime || '10:00',
    subject: editingLesson?.subject || fixedSubject || '',
    lessonType: editingLesson?.lessonType || fixedLessonType || 'Лекция',
    prepods: editingLesson?.prepods || [],
    auditoriya: editingLesson?.auditoriya || '',
    roomId: editingLesson?.roomId ?? null,
    groups: editingLesson?.groups || fixedGroups || [],
    audienceIds: editingLesson?.audienceIds ?? fixedAudienceIds ?? [],
    comment: editingLesson?.comment ?? '',
    lockMask: editingLesson?.lockMask ?? 0
  }));
  
  const [isPrepodPickerOpen, setIsPrepodPickerOpen] = useState(false);
  const [isRoomPickerOpen, setIsRoomPickerOpen] = useState(false);
  const [isAudiencePickerOpen, setIsAudiencePickerOpen] = useState(false);

  // Обновляем formData при изменении editingLesson
  useEffect(() => {
    setSubmissionErrors([]);
    setIsSubmitting(false);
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
        groups: editingLesson.groups ?? fixedGroups ?? [],
        audienceIds: editingLesson.audienceIds ?? fixedAudienceIds ?? [],
        comment: editingLesson.comment ?? '',
        lockMask: editingLesson.lockMask ?? 0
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
        groups: fixedGroups || [],
        audienceIds: fixedAudienceIds ?? [],
        comment: '',
        lockMask: 0
      });
    }
  }, [editingLesson, fixedAudienceIds, fixedGroups, fixedLessonType, fixedSubject]);

  const applyAudienceSelection = (audiences: Array<{ id: number; name: string }>) => {
    const unique = Array.from(new Map(audiences.map((audience) => [audience.id, audience])).values())
    setSubmissionErrors([])
    setFormData((current) => ({
      ...current,
      audienceIds: unique.map((audience) => audience.id),
      groups: unique.map((audience) => audience.name)
    }))
    setIsAudiencePickerOpen(false)
  }

  const removeAudience = (audienceId: number) => {
    setSubmissionErrors([])
    setFormData((current) => {
      const index = (current.audienceIds ?? []).indexOf(audienceId)
      if (index < 0) return current
      return {
        ...current,
        audienceIds: (current.audienceIds ?? []).filter((id) => id !== audienceId),
        groups: current.groups.filter((_, groupIndex) => groupIndex !== index)
      }
    })
  }

  const handleSubmit = async () => {
    if (!formData.date || !formData.subject || !formData.startTime || !formData.endTime) return

    setIsSubmitting(true)
    setSubmissionErrors([])

    try {
      const result = await onSubmit(formData)
      if (result && !result.success) {
        setSubmissionErrors(result.errors?.length ? result.errors : ['Размещение занятия недопустимо.'])
        return
      }
      onClose()
    } catch (error) {
      setSubmissionErrors([
        error instanceof Error && error.message.trim()
          ? error.message
          : 'Не удалось проверить размещение занятия.'
      ])
    } finally {
      setIsSubmitting(false)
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
    setSubmissionErrors([])
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const removePrepod = (prepod: string) => {
    setSubmissionErrors([])
    setFormData(prev => ({
      ...prev,
      prepods: prev.prepods.filter(p => p !== prepod)
    }));
  };

  const selectPrepod = (prepod: string, prepodId?: number) => {
    setSubmissionErrors([])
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
    setSubmissionErrors([])
    setFormData(prev => ({
      ...prev,
      auditoriya: room.value,
      roomId: Number.isFinite(roomId) && roomId > 0 ? roomId : null
    }));
    setIsRoomPickerOpen(false);
  };

  // Закрытие по Escape
  useEffect(() => {
    if (!isOpen) setHelpOpen(false);
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !helpOpen && !isAudiencePickerOpen && !isPrepodPickerOpen && !isRoomPickerOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [helpOpen, isAudiencePickerOpen, isOpen, isPrepodPickerOpen, isRoomPickerOpen, onClose]);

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
            {editingLesson ? 'Изменить проведение' : 'Добавить проведение'}
          </h3>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onMouseDown={(event) => event.stopPropagation()}
              onClick={() => setHelpOpen(true)}
              aria-label="Открыть справку по редактору занятия"
              title="Справка по редактору занятия"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#2f6f9f] hover:bg-[#e9f3fa] hover:text-[#0b2b50] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]"
            >
              <CircleHelp className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
            <button
              onMouseDown={(event) => event.stopPropagation()}
              onClick={onClose}
              aria-label="Закрыть редактор занятия"
              className="flex h-7 w-7 cursor-pointer items-center justify-center text-xl font-bold text-[#475569] hover:bg-[#ece7cf] hover:text-[#111827]"
              type="button"
            >
              ×
            </button>
          </div>
        </div>

        {/* Содержимое формы */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="space-y-4">
            {submissionErrors.length > 0 ? (
              <div
                className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
                role="alert"
                aria-live="assertive"
              >
                <div className="mb-1 font-semibold">Проведение нельзя сохранить</div>
                <ul className="list-disc space-y-1 pl-5">
                  {submissionErrors.map((message, index) => (
                    <li key={`${index}-${message}`}>{message}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Дата и время проведения */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Дата проведения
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
                  {formData.subject || 'Предмет занятия не задан'}
                </div>
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Тип занятия
                </label>
                <div className={`${oneCPanelClassName} w-full rounded-sm px-3 py-2 text-gray-700`}>
                  {formData.lessonType || 'Тип занятия не задан'}
                </div>
              </div>
            </div>

            {/* Преподаватели */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Преподаватели
              </label>
              <div className="flex gap-1">
                <div className="flex min-h-[38px] flex-1 flex-wrap items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1.5">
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
                  className="min-w-[88px] cursor-pointer rounded-md bg-gray-500 px-3 py-1.5 text-sm text-white hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-500"
                  title="Выбрать из списка"
                >
                  Выбрать
                </button>
              </div>
            </div>

            {/* Состав слушателей */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Состав слушателей
              </label>
              <div className="flex gap-1">
                <div className="flex min-h-[38px] flex-1 flex-wrap items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1.5">
                  {formData.groups.map((group, index) => (
                    <span
                      key={`${formData.audienceIds?.[index] ?? index}-${group}`}
                      className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-800"
                    >
                      {group}
                      {formData.audienceIds?.[index] ? (
                        <button
                          type="button"
                          onClick={() => removeAudience(formData.audienceIds![index])}
                          className="ml-1 cursor-pointer text-gray-600 hover:text-red-700"
                          title="Убрать состав из занятия"
                        >
                          ×
                        </button>
                      ) : null}
                    </span>
                  ))}
                  {formData.groups.length === 0 && (
                    <span className="text-sm text-gray-500">Состав слушателей не задан</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsAudiencePickerOpen(true)}
                  className="min-w-[88px] cursor-pointer rounded-md bg-gray-500 px-3 py-1.5 text-sm text-white hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-500"
                  title="Изменить или расширить состав слушателей"
                >
                  Выбрать
                </button>
              </div>
            </div>

            {/* Аудитория */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Аудитория
              </label>
              <div className="flex gap-1">
                <div className="flex min-h-[38px] flex-1 items-center rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700">
                  {formData.auditoriya || <span className="text-gray-500">Аудитория не выбрана</span>}
                </div>
                <button
                  type="button"
                  onClick={() => setIsRoomPickerOpen(true)}
                  className="min-w-[88px] cursor-pointer rounded-md bg-gray-500 px-3 py-1.5 text-sm text-white hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-500"
                  title="Выбрать аудиторию"
                >
                  Выбрать
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Комментарий к занятию
              </label>
              <textarea
                value={formData.comment ?? ''}
                onChange={(event) => handleInputChange('comment', event.target.value)}
                maxLength={1000}
                rows={2}
                className="w-full resize-y rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Например: перенос, замена аудитории, особые условия"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={(formData.lockMask ?? 0) > 0}
                onChange={(event) => handleInputChange('lockMask', event.target.checked ? 31 : 0)}
                className="mt-0.5 h-4 w-4"
              />
              <span>
                <span className="block font-medium">Закрепить размещение</span>
                <span className="block text-xs text-gray-500">Автосоставление не должно менять дату, время, преподавателей, состав и аудиторию.</span>
              </span>
            </label>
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
              onClick={() => void handleSubmit()}
              disabled={isSubmitting || !formData.date || !formData.subject || !formData.startTime || !formData.endTime}
              className="cursor-pointer rounded-md bg-[#3b7fb3] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#7fb0d4] disabled:opacity-70"
            >
              {isSubmitting ? 'Проверка...' : editingLesson ? 'Обновить' : 'Добавить'}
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

      <AudiencePicker
        isOpen={isAudiencePickerOpen}
        onClose={() => setIsAudiencePickerOpen(false)}
        onSelect={(audience) => applyAudienceSelection([audience])}
        onSelectMany={applyAudienceSelection}
        selectedAudienceIds={formData.audienceIds ?? []}
        facultyId={facultyId}
        lessonType={formData.lessonType}
        planId={planId}
        subPlanId={subPlanId}
        yearEnter={yearEnter}
        numTerm={numTerm}
        subjectId={subjectId}
        timetableId={timetableId}
        subjectName={formData.subject}
      />
      {/* Alert для подтверждения удаления */}
      <Alert
        isOpen={deleteAlert}
        title="Удаление проведения"
        message={`Вы действительно хотите удалить проведение занятия "${formData.subject}" (${new Date(formData.date).toLocaleDateString('ru-RU')}, ${formData.startTime})? Это действие нельзя отменить.`}
        type="danger"
        confirmText="Удалить"
        cancelText="Отмена"
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
      <HelpDocumentDialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Справка: добавление и редактирование занятия"
        summary="Поля занятия, проверки размещения, ручные изменения, удаление и технический поток"
        slug="lesson-editor"
        frameTitle="Справка по редактору отдельного занятия"
      />
    </div>
  );
}
