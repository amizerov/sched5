'use client';

import { GroupData } from './actions';
import { useEffect, useRef, useState } from 'react';

interface TableGroupsProps {
  groups: GroupData[];
  loading: boolean;
  selectedFac: number | null;
}

export default function TableGroups({ groups, loading, selectedFac }: TableGroupsProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const customScrollRef = useRef<HTMLDivElement>(null);
  const [scrollHeight, setScrollHeight] = useState(0);
  const [clientHeight, setClientHeight] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const [scrollbarTrackHeight, setScrollbarTrackHeight] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartY, setDragStartY] = useState(0);
  const [dragStartScrollTop, setDragStartScrollTop] = useState(0);

  // Обновляем параметры скролла
  useEffect(() => {
    const container = scrollContainerRef.current;
    const customScroll = customScrollRef.current;
    if (!container || !customScroll) return;

    const updateScrollParams = () => {
      const newScrollHeight = container.scrollHeight;
      const newClientHeight = container.clientHeight;
      const newScrollTop = container.scrollTop;
      const newScrollbarTrackHeight = customScroll.getBoundingClientRect().height;
         
      setScrollHeight(newScrollHeight);
      setClientHeight(newClientHeight);
      setScrollTop(newScrollTop);
      setScrollbarTrackHeight(newScrollbarTrackHeight);
    };

    // Первоначальное обновление
    setTimeout(updateScrollParams, 100); // Небольшая задержка для полной загрузки
    
    // Обработчик скролла
    const handleScroll = () => {
      setScrollTop(container.scrollTop);
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    
    // Обновляем при изменении размера
    const resizeObserver = new ResizeObserver(updateScrollParams);
    resizeObserver.observe(container);
    resizeObserver.observe(customScroll);

    return () => {
      container.removeEventListener('scroll', handleScroll);
      resizeObserver.disconnect();
    };
  }, [groups]);

  // Обработчик начала перетаскивания ползунка
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    setDragStartY(e.clientY);
    setDragStartScrollTop(scrollTop);
    document.body.style.userSelect = 'none'; // Отключаем выделение текста
  };

  // Обработчик перетаскивания
  const handleMouseMove = (e: MouseEvent) => {
    if (!isDragging || !scrollContainerRef.current) return;
    
    const deltaY = e.clientY - dragStartY;
    const maxScrollTop = scrollHeight - clientHeight;
    const scrollRatio = deltaY / (scrollbarTrackHeight - thumbHeight);
    const newScrollTop = dragStartScrollTop + (scrollRatio * maxScrollTop);
    
    const clampedScrollTop = Math.max(0, Math.min(newScrollTop, maxScrollTop));
    scrollContainerRef.current.scrollTop = clampedScrollTop;
  };

  // Обработчик окончания перетаскивания
  const handleMouseUp = () => {
    setIsDragging(false);
    document.body.style.userSelect = ''; // Включаем обратно выделение текста
  };

  // Добавляем глобальные обработчики для перетаскивания
  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, dragStartY, dragStartScrollTop, scrollbarTrackHeight, scrollHeight, clientHeight]);

  // Обработчик клика по кастомному скроллбару
  const handleCustomScroll = (e: React.MouseEvent) => {
    const container = scrollContainerRef.current;
    const customScroll = customScrollRef.current;
    if (!container || !customScroll) return;

    const rect = customScroll.getBoundingClientRect();
    const clickY = e.clientY - rect.top;
    const scrollRatio = clickY / rect.height;
    const newScrollTop = scrollRatio * (scrollHeight - clientHeight);
    
    container.scrollTop = Math.max(0, Math.min(newScrollTop, scrollHeight - clientHeight));
  };

  // Вычисляем параметры для кастомного скроллбара
  const scrollbarVisible = scrollHeight > clientHeight && groups.length > 0;
  const thumbHeight = scrollbarVisible && scrollbarTrackHeight > 0 ? 
    Math.max(20, (clientHeight / scrollHeight) * scrollbarTrackHeight) : 50;
  const maxThumbTop = Math.max(0, scrollbarTrackHeight - thumbHeight); // Максимальная позиция бегунка
  const thumbTop = scrollbarVisible && scrollHeight > clientHeight && maxThumbTop > 0 ? 
    (scrollTop / (scrollHeight - clientHeight)) * maxThumbTop : 0;

  if (loading) {
    return (
      <div className="text-center py-4">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
        <p className="mt-2">Загрузка групп...</p>
      </div>
    );
  }

  if (selectedFac === null) {
    return (
      <div className="text-center py-8 text-gray-500">
        <p>Выберите факультет для отображения групп</p>
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        <p>Нет данных для выбранного факультета и года</p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-gray-300 rounded-lg overflow-hidden shadow-sm relative">
        {/* Стили для фиксированной границы шапки */}
        <style jsx>{`
          .header-with-border::after {
            content: '';
            position: absolute;
            bottom: 0;
            left: 0;
            right: -17px;
            height: 1px;
            background-color: #d1d5db;
            z-index: 25;
            pointer-events: none;
          }
        `}</style>
        
        {/* Прокручиваемое содержимое с фиксированной шапкой */}
        <div 
            ref={scrollContainerRef}
            className="overflow-auto"
            style={{ 
            maxHeight: 'calc(100vh - 280px)', // Оставляем место для шапки страницы, панели управления и футера
            paddingRight: '17px', // Отступ справа для скроллбара
            marginRight: '-17px'   // Компенсируем отступ
            }}
        >
            <table className="w-full border-collapse" style={{ tableLayout: 'auto' }}>
            {/* Фиксированная шапка таблицы */}
            <thead className="bg-gray-50 sticky top-0 z-10 header-with-border">
                {/* Заполнитель для области скроллбара */}
                <tr>
                    <th className="absolute top-0 right-0 w-4 h-full bg-gray-50 border-b border-gray-300 z-20" style={{ transform: 'translateX(100%)' }}></th>
                </tr>
                <tr>
                <th className="px-3 py-3 text-left text-sm font-semibold text-gray-700 whitespace-nowrap">Группа</th>
                <th className="px-3 py-3 text-left text-sm font-semibold text-gray-700 whitespace-nowrap">Курс</th>
                <th className="px-3 py-3 text-left text-sm font-semibold text-gray-700 border-b border-gray-300 bg-gray-50 whitespace-nowrap">Форма</th>
                <th className="px-3 py-3 text-left text-sm font-semibold text-gray-700 border-b border-gray-300 bg-gray-50 whitespace-nowrap">Тип</th>
                <th className="px-3 py-3 text-left text-sm font-semibold text-gray-700 border-b border-gray-300 bg-gray-50">План</th>
                <th className="px-3 py-3 text-left text-sm font-semibold text-gray-700 border-b border-gray-300 bg-gray-50">Подплан</th>
                <th className="px-3 py-3 text-left text-sm font-semibold text-gray-700 border-b border-gray-300 bg-gray-50">Специальность</th>
                <th className="px-3 py-3 text-left text-sm font-semibold text-gray-700 border-b border-gray-300 bg-gray-50 whitespace-nowrap">Студентов</th>
                </tr>
            </thead>
            
            {/* Содержимое таблицы */}
            <tbody>
                {groups.map((group, index) => (
                <tr
                    key={index}
                    className="hover:bg-gray-50 transition-colors"
                >
                    <td className="px-3 py-3 text-sm font-medium text-gray-900 border-b border-gray-100 whitespace-nowrap">{group.Группа}</td>
                    <td className="px-3 py-3 text-sm text-gray-700 border-b border-gray-100 whitespace-nowrap">{group.Курс}</td>
                    <td className="px-3 py-3 text-sm text-gray-700 border-b border-gray-100 whitespace-nowrap">{group.Форма?.trim()}</td>
                    <td className="px-3 py-3 text-sm text-gray-700 border-b border-gray-100 whitespace-nowrap">{group.Тип?.trim()}</td>
                    <td className="px-3 py-3 text-sm text-gray-700 border-b border-gray-100">{group.План?.trim()}</td>
                    <td className="px-3 py-3 text-sm text-gray-700 border-b border-gray-100">{group.Подплан?.trim()}</td>
                    <td className="px-3 py-3 text-sm text-gray-700 border-b border-gray-100">{group.Специальность?.trim()}</td>
                    <td className="px-3 py-3 text-sm text-gray-900 font-medium border-b border-gray-100  whitespace-nowrap">{group.Студентов}</td>
                </tr>
                ))}
            </tbody>
            </table>
        </div>

        {/* Кастомный скроллбар - всегда показываем для тестирования */}
        <div 
            ref={customScrollRef}
            className="absolute top-14 right-1 w-3 bg-gray-200 hover:bg-gray-300 transition-colors duration-200 cursor-pointer z-20 rounded-full border border-gray-300"
            style={{ 
            height: 'calc(100vh - 350px)' // Уменьшаем высоту, чтобы не заезжать на футер
            }}
            onClick={handleCustomScroll}
        >
            {/* Трек скроллбара */}
            <div className="relative w-full h-full">
            {/* Ползунок скроллбара - всегда показываем */}
            <div
                className={`absolute left-1/2 transform -translate-x-1/2 w-2 bg-gradient-to-b from-gray-500 to-blue-700 hover:from-gray-600 hover:to-blue-800 rounded-full shadow-lg transition-all duration-200 cursor-grab active:cursor-grabbing border border-blue-300 ${isDragging ? 'cursor-grabbing scale-110' : ''}`}
                style={{
                height: Math.max(20, thumbHeight) + 'px',
                top: thumbTop + 'px',
                }}
                onMouseDown={handleMouseDown}
            >
                {/* Блик на ползунке */}
                <div className="absolute top-1 left-1/2 transform -translate-x-1/2 w-0.5 h-2 bg-white/50 rounded-full"></div>
            </div>
            </div>
        </div>
        
        {/* Футер с информацией о количестве групп */}
        <div className="bg-gray-50 border-t border-gray-300 px-4 py-2">
            <p className="text-sm text-gray-600">
            Всего групп: <span className="font-semibold">{groups.length}</span>
            </p>
        </div>
    </div>
  );
}