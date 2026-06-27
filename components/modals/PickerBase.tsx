'use client';

import { useState, useEffect, useRef, ReactNode } from 'react';

export interface PickerItem {
  id: string | number;
  label: string;
  value: any;
  disabled?: boolean;
  subtitle?: string; // для дополнительной информации
}

export interface WindowState {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PickerBaseProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  items: PickerItem[];
  onSelect: (item: PickerItem) => void;
  selectedValue?: string;
  searchPlaceholder?: string;
  storageKey: string; // для localStorage
  defaultSize?: Partial<WindowState>;
  allowCustomInput?: boolean;
  customInputPlaceholder?: string;
  onCustomInput?: (value: string) => void;
  loading?: boolean;
  error?: string;
  emptyText?: string;
  listHeader?: ReactNode;
  statusText?: ReactNode;
  hideSearch?: boolean;
  renderItem?: (item: PickerItem, isSelected: boolean) => ReactNode;
}

const DEFAULT_STATE: WindowState = {
  x: 100,
  y: 100,
  width: 500,
  height: 600
};

export default function PickerBase({
  isOpen,
  onClose,
  title,
  items,
  onSelect,
  selectedValue,
  searchPlaceholder = "Поиск...",
  storageKey,
  defaultSize = {},
  allowCustomInput = false,
  customInputPlaceholder = "Или введите свой вариант",
  onCustomInput,
  loading = false,
  error = '',
  emptyText = 'Ничего не найдено',
  listHeader,
  statusText,
  hideSearch = false,
  renderItem
}: PickerBaseProps) {
  const [windowState, setWindowState] = useState<WindowState>({
    ...DEFAULT_STATE,
    ...defaultSize
  });
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const [searchQuery, setSearchQuery] = useState('');
  const [isInitialized, setIsInitialized] = useState(false);
  
  const modalRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);

  // Фильтрация элементов по поисковому запросу
  const filteredItems = hideSearch
    ? items
    : items.filter(item =>
      item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.subtitle && item.subtitle.toLowerCase().includes(searchQuery.toLowerCase())) ||
      item.value.toString().toLowerCase().includes(searchQuery.toLowerCase())
    );
  const isSubjectPicker = storageKey === 'subjectPickerModal';
  const subjectStatusText = isSubjectPicker
    ? `Дисциплин: ${new Set(filteredItems.map((item) => item.label.trim())).size} • Строк нагрузки: ${filteredItems.length}`
    : null;
  const showsCommonPlanPart = isSubjectPicker && items.length > 0 && items.every((item) => item.subtitle?.toLocaleLowerCase('ru').includes('общая часть'));

  // Загружаем сохраненное состояние окна
  useEffect(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setWindowState({ ...DEFAULT_STATE, ...defaultSize, ...parsed });
      } catch (e) {
        console.error('Ошибка загрузки состояния окна:', e);
        setWindowState({ ...DEFAULT_STATE, ...defaultSize });
      }
    } else {
      // Если нет сохраненного состояния, устанавливаем размер по умолчанию
      setWindowState({ ...DEFAULT_STATE, ...defaultSize });
    }
    setIsInitialized(true);
  }, [storageKey]); // убираем defaultSize из зависимостей

  // Сохраняем состояние окна - используем отдельный useEffect без isInitialized в зависимостях
  useEffect(() => {
    if (!isInitialized) return; // не сохраняем до инициализации
    
    const timeoutId = setTimeout(() => {
      localStorage.setItem(storageKey, JSON.stringify(windowState));
    }, 100); // небольшая задержка чтобы избежать частых записей
    
    return () => clearTimeout(timeoutId);
  }, [windowState, storageKey]);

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
        
        const newWidth = Math.max(300, Math.min(window.innerWidth - windowState.x, resizeStart.width + deltaX));
        const newHeight = Math.max(200, Math.min(window.innerHeight - windowState.y, resizeStart.height + deltaY));
        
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

  const defaultRenderItem = (item: PickerItem, isSelected: boolean) => (
    <div className={`w-full text-left px-3 py-2 rounded transition-colors duration-150 ${
      isSelected
        ? 'bg-blue-100 text-blue-800 border-l-4 border-blue-500'
        : 'hover:bg-gray-100'
    }`}>
      <div className="text-sm font-medium">{item.label}</div>
      {item.subtitle && (
        <div className="text-xs text-gray-500">{item.subtitle}</div>
      )}
    </div>
  );

  const handleCustomInputKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const value = (e.target as HTMLInputElement).value.trim();
      if (value && onCustomInput) {
        onCustomInput(value);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center">
      {/* Прозрачный backdrop - блокирует взаимодействие с содержимым под модальным окном */}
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
          minWidth: 300,
          minHeight: 200
        }}
        onMouseDown={handleMouseDown}
      >
        {/* Заголовок окна */}
        <div 
          ref={headerRef}
          className="px-4 py-3 bg-gray-100 border-b border-gray-200 rounded-t-lg cursor-move flex justify-between items-center"
        >
          <h3 className="text-lg font-medium text-gray-800">{title}</h3>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-xl font-bold w-6 h-6 flex items-center justify-center cursor-pointer hover:bg-gray-200"
            type="button"
          >
            ×
          </button>
        </div>

        {/* Поиск */}
        {!hideSearch ? <div className="px-4 py-3 border-b border-gray-200">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div> : null}

        {/* Список элементов */}
        <div className="flex-1 overflow-y-auto p-2">
          {loading ? (
            <div className="flex items-center justify-center h-32">
              <div className="text-gray-500">Загрузка...</div>
            </div>
          ) : error ? (
            <div className="flex items-center justify-center h-32">
              <div className="text-red-500 text-center">
                <div className="mb-2">⚠️</div>
                <div>{error}</div>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              {listHeader}
              {showsCommonPlanPart ? <div className="rounded-md border border-[#dbe4ee] bg-[#f8fafc] px-3 py-2 text-xs text-[#64748b]">Показана только общая часть плана. Предметы специализаций находятся в других подпланах.</div> : null}
              {filteredItems.map((item) => {
                const isSelected = selectedValue === item.value || selectedValue === item.label;
                return (
                  <button
                    key={item.id}
                    onClick={() => onSelect(item)}
                    disabled={item.disabled}
                    className={`w-full text-left ${item.disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    {renderItem ? renderItem(item, isSelected) : defaultRenderItem(item, isSelected)}
                  </button>
                );
              })}
              {filteredItems.length === 0 && !loading && (
                <div className="text-center text-gray-500 py-4">
                  {emptyText}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Пользовательский ввод */}
        {allowCustomInput && (
          <div className="px-4 py-3 border-t border-gray-200">
            <input
              type="text"
              placeholder={customInputPlaceholder}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              onKeyPress={handleCustomInputKeyPress}
            />
          </div>
        )}

        {/* Статусная строка */}
        <div className="px-4 py-2 bg-gray-50 border-t border-gray-200 text-xs text-gray-600 flex justify-between rounded-b-lg">
          <span>{statusText ?? subjectStatusText ?? `Найдено: ${filteredItems.length}`}</span>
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
    </div>
  );
}
