'use client';

import { GroupData } from './actions';

interface TableGroupsProps {
  groups: GroupData[];
  loading: boolean;
  selectedFac: number | null;
  onEditGroup?: (group: GroupData) => void;
}

export default function TableGroups({ groups, loading, selectedFac, onEditGroup }: TableGroupsProps) {
  if (loading) {
    return (
      <div className="rounded-lg border border-[var(--app-border)] bg-white/92 py-12 text-center shadow-[var(--app-shadow-lg)]">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
        <p className="mt-3 text-sm font-medium text-[#667a96]">Загрузка групп...</p>
      </div>
    );
  }

  if (selectedFac === null) {
    return (
      <div className="rounded-lg border border-[var(--app-border)] bg-white/92 px-6 py-12 text-center shadow-[var(--app-shadow-lg)]">
        <h3 className="text-xl font-bold text-[#0b2b50]">Факультет не выбран</h3>
        <p className="mt-2 text-sm leading-5 text-[#667a96]">Выберите факультет, чтобы увидеть группы.</p>
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--app-border)] bg-white/92 px-6 py-12 text-center shadow-[var(--app-shadow-lg)]">
        <h3 className="text-xl font-bold text-[#0b2b50]">Группы не найдены</h3>
        <p className="mt-2 text-sm leading-5 text-[#667a96]">Нет данных для выбранного факультета и года поступления.</p>
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-lg border border-[var(--app-border)] bg-white/92 shadow-[var(--app-shadow-lg)]">
      <div className="flex items-center justify-between border-b border-[#e8edf3] px-5 py-4">
        <h3 className="text-lg font-bold text-[#0b2b50]">Список групп</h3>
        <span className="rounded-full bg-[var(--app-gold-soft)] px-3 py-1 text-sm font-bold text-[#a06c00]">Всего: {groups.length}</span>
      </div>

      <div className="max-h-[calc(100vh-360px)] overflow-auto">
        <table className="w-full min-w-[1040px] border-collapse">
          <thead className="sticky top-0 z-10 border-b border-[#e8edf3] bg-[#fffdf8]">
            <tr>
              <th className="px-5 py-3 text-left text-xs font-bold uppercase text-[#667a96]">Группа</th>
              <th className="px-5 py-3 text-left text-xs font-bold uppercase text-[#667a96]">Курс</th>
              <th className="px-5 py-3 text-left text-xs font-bold uppercase text-[#667a96]">Форма</th>
              <th className="px-5 py-3 text-left text-xs font-bold uppercase text-[#667a96]">Тип</th>
              <th className="px-5 py-3 text-left text-xs font-bold uppercase text-[#667a96]">План</th>
              <th className="px-5 py-3 text-left text-xs font-bold uppercase text-[#667a96]">Подплан</th>
              <th className="px-5 py-3 text-left text-xs font-bold uppercase text-[#667a96]">Специальность</th>
              <th className="px-5 py-3 text-right text-xs font-bold uppercase text-[#667a96]">Студентов</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#edf0f4]">
            {groups.map((group, index) => (
              <tr
                key={`${group.Sub_Plan_ID}-${group.Группа}-${index}`}
                className="cursor-pointer transition-colors hover:bg-[var(--app-accent-hover)]"
                onDoubleClick={() => onEditGroup?.(group)}
                title="Двойной клик - редактировать группу"
              >
                <td className="px-5 py-4 text-sm font-bold text-[#0b2b50] whitespace-nowrap">{group.Группа}</td>
                <td className="px-5 py-4 text-sm font-semibold text-[#0b2b50] whitespace-nowrap">{group.Курс}</td>
                <td className="px-5 py-4 text-sm text-[#475569] whitespace-nowrap">{group.Форма?.trim()}</td>
                <td className="px-5 py-4 text-sm text-[#475569] whitespace-nowrap">{group.Тип?.trim()}</td>
                <td className="px-5 py-4 text-sm text-[#475569]">{group.План?.trim()}</td>
                <td className="px-5 py-4 text-sm text-[#475569]">{group.Подплан?.trim()}</td>
                <td className="px-5 py-4 text-sm text-[#475569]">{group.Специальность?.trim()}</td>
                <td className="px-5 py-4 text-right text-sm font-bold text-[#0b2b50] whitespace-nowrap">{group.Студентов}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}