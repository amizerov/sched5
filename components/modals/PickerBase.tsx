'use client';

import { useEffect, useMemo, useState, ReactNode } from 'react';
import { ErrorCloud } from '@/components/InfoCloud';
import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCSelectedRowClassName,
  oneCWindowClassName,
  ResizeHandles,
  useWindowChrome
} from './windowChrome';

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
  searchInHeader?: boolean;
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
  searchInHeader = false,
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
  const [searchQuery, setSearchQuery] = useState('');
  const [isErrorDismissed, setIsErrorDismissed] = useState(false);
  const initialWindowState = useMemo(() => ({ ...DEFAULT_STATE, ...defaultSize }), [defaultSize]);
  const { windowState, windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: initialWindowState,
    minWidth: 300,
    minHeight: 200,
    storageKey
  });

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    setIsErrorDismissed(false);
  }, [error, isOpen]);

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

  if (!isOpen) return null;

  const defaultRenderItem = (item: PickerItem, isSelected: boolean) => (
    <div className={`w-full text-left px-3 py-2 rounded transition-colors duration-150 ${
      isSelected
        ? `${oneCSelectedRowClassName} text-[#1f2937] border-l-4 border-[#d8a600]`
        : 'hover:bg-[#fff8d9]'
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
      <ErrorCloud
        isVisible={Boolean(error) && !isErrorDismissed}
        message={error}
        onClose={() => setIsErrorDismissed(true)}
      />
      {/* Прозрачный backdrop - блокирует взаимодействие с содержимым под модальным окном */}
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
          <h3 className="truncate text-lg font-semibold text-[#111827]">{title}</h3>
          <div className="ml-4 flex min-w-0 items-center gap-2">
            {searchInHeader && !hideSearch ? (
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                onMouseDown={(event) => event.stopPropagation()}
                placeholder={searchPlaceholder}
                className="h-8 w-56 rounded-sm border border-[#aeb8c4] bg-white px-3 text-sm font-normal text-[#111827] shadow-sm focus:border-[#d8a600] focus:outline-none focus:ring-1 focus:ring-[#f3d36b]"
              />
            ) : null}
            <button
              onClick={onClose}
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center text-xl font-bold text-[#475569] hover:bg-[#ece7cf] hover:text-[#111827]"
              type="button"
            >
              ×
            </button>
          </div>
        </div>

        {/* Поиск */}
        {!hideSearch && !searchInHeader ? <div className="border-b border-[#d6dbe2] bg-[#fffdf2] px-4 py-3">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full rounded-sm border border-[#aeb8c4] bg-white px-3 py-2 focus:border-[#d8a600] focus:outline-none focus:ring-1 focus:ring-[#f3d36b]"
          />
        </div> : null}

        {/* Список элементов */}
        <div className="flex-1 overflow-y-auto p-2">
          {loading ? (
            <div className="flex items-center justify-center h-32">
              <div className="text-gray-500">Загрузка...</div>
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
        <div className={`${oneCFooterClassName} flex justify-between px-4 py-2 text-xs text-[#475569]`}>
          <span>{statusText ?? subjectStatusText ?? `Найдено: ${filteredItems.length}`}</span>
          <span>{windowState.width}×{windowState.height}</span>
        </div>

        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
      </div>
    </div>
  );
}
