'use client';

// Компонент выбора типа обучения
// Используется для фильтрации предметов в процедуре am_GetSubjects по параметру @Fk_Type
interface TypeBusinessOption {
  id: number;
  name: string;
}

const TYPE_BUSINESS_OPTIONS: TypeBusinessOption[] = [
  { id: 1, name: 'Бакалавр' },
  { id: 2, name: 'Магистр' },
  { id: 3, name: 'Специалист' }
];

interface TypeBusinessProps {
  value: number;
  onChange: (value: number) => void;
  className?: string;
  disabled?: boolean;
}

export default function TypeBusiness({
  value,
  onChange,
  className = "",
  disabled = false
}: TypeBusinessProps) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(parseInt(e.target.value))}
      disabled={disabled}
      className={`px-2 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer ${className}`}
    >
      {TYPE_BUSINESS_OPTIONS.map(option => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </select>
  );
}