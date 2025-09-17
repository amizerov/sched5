'use client';

import { useState, useEffect, useRef } from 'react';
import { Faculty } from './actions';

interface SelectFacultyModalProps {
  isOpen: boolean;
  onClose: () => void;
  faculties: Faculty[];
  onSelect: (faculty: Faculty) => void;
  selectedFacName: string;
}

interface WindowState {
  x: number;
  y: number;
  width: number;
  height: number;
}

const DEFAULT_STATE: WindowState = {
  x: 100,
  y: 100,
  width: 500,
  height: 400
};

export default function SelectFacultyModal({ 
  isOpen, 
  onClose, 
  faculties, 
  onSelect, 
  selectedFacName 
}: SelectFacultyModalProps) {
  const [windowState, setWindowState] = useState<WindowState>(DEFAULT_STATE);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, width: 0, height: 0 });
  
  const modalRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);

  // Загружаем сохраненное состояние окна
  useEffect(() => {
    const saved = localStorage.getItem('selectFacultyModal');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setWindowState(parsed);
      } catch (e) {
        console.error('Ошибка загрузки состояния окна:', e);
      }
    }
  }, []);

  // Сохраняем состояние окна
  useEffect(() => {
    localStorage.setItem('selectFacultyModal', JSON.stringify(windowState));
  }, [windowState]);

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

  const handleMouseMove = (e: MouseEvent) => {
    if (isDragging) {
      setWindowState(prev => ({
        ...prev,
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y
      }));
    } else if (isResizing) {
      const newWidth = Math.max(300, resizeStart.width + (e.clientX - resizeStart.x));
      const newHeight = Math.max(200, resizeStart.height + (e.clientY - resizeStart.y));
      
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

  // Обработчик изменения размера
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

  // Глобальные обработчики мыши
  useEffect(() => {
    if (isDragging || isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, isResizing, dragStart, resizeStart]);

  // Предотвращаем выделение текста при перетаскивании
  useEffect(() => {
    if (isDragging || isResizing) {
      document.body.style.userSelect = 'none';
    } else {
      document.body.style.userSelect = '';
    }

    return () => {
      document.body.style.userSelect = '';
    };
  }, [isDragging, isResizing]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 pointer-events-none">
      <div
        ref={modalRef}
        className="bg-white rounded-lg shadow-2xl border border-gray-300 overflow-hidden pointer-events-auto"
        style={{
          position: 'absolute',
          left: windowState.x,
          top: windowState.y,
          width: windowState.width,
          height: windowState.height,
          cursor: isDragging ? 'grabbing' : 'default'
        }}
      >
        {/* Заголовок окна */}
        <div
          ref={headerRef}
          className="bg-gradient-to-r from-blue-500 to-blue-600 text-white px-4 py-2 flex justify-between items-center cursor-grab active:cursor-grabbing select-none"
          onMouseDown={handleMouseDown}
        >
          <div className="flex items-center space-x-2">
            <div className="w-4 h-4 bg-white bg-opacity-20 rounded-sm flex items-center justify-center">
              <div className="w-2 h-2 bg-white rounded-sm"></div>
            </div>
            <span className="font-medium text-sm">Выбор факультета</span>
          </div>
          
          <button
            onClick={onClose}
            className="w-8 h-8 hover:bg-red-500 hover:bg-opacity-80 rounded flex items-center justify-center transition-colors duration-200"
            title="Закрыть"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Содержимое окна */}
        <div className="flex flex-col h-full">
          {/* Строка поиска */}
          <div className="p-4 border-b border-gray-200">
            <input
              type="text"
              placeholder="Поиск факультета..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Список факультетов */}
          <div className="flex-1 overflow-y-auto p-2">
            <div className="space-y-1">
              {faculties.map((faculty) => (
                <button
                  key={faculty.Nfirm}
                  onClick={() => onSelect(faculty)}
                  className={`w-full text-left px-3 py-2 rounded transition-colors duration-150 ${
                    faculty.Firm_Name === selectedFacName
                      ? 'bg-blue-100 text-blue-800 border-l-4 border-blue-500'
                      : 'hover:bg-gray-100'
                  }`}
                >
                  <div className="text-sm font-medium">{faculty.Firm_Name}</div>
                  <div className="text-xs text-gray-500">ID: {faculty.Nfirm}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Статусная строка */}
          <div className="px-4 py-2 bg-gray-50 border-t border-gray-200 text-xs text-gray-600 flex justify-between">
            <span>Найдено: {faculties.length}</span>
            <span>{windowState.width}×{windowState.height}</span>
          </div>
        </div>

        {/* Ручка изменения размера */}
        <div
          className="absolute bottom-0 right-0 w-4 h-4 cursor-nw-resize"
          onMouseDown={handleResizeMouseDown}
          title="Изменить размер"
        >
          <div className="absolute bottom-1 right-1 w-2 h-2 border-r-2 border-b-2 border-gray-400"></div>
          <div className="absolute bottom-0.5 right-2 w-2 h-2 border-r-2 border-b-2 border-gray-400"></div>
          <div className="absolute bottom-2 right-0.5 w-2 h-2 border-r-2 border-b-2 border-gray-400"></div>
        </div>
      </div>
    </div>
  );
}