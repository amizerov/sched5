'use client';

import type { AudienceRegistryItem } from '@/lib/audienceTypes';

interface TableGroupsProps {
  groups: AudienceRegistryItem[];
  loading: boolean;
  selectedFac: number | null;
}

function audienceStudentCount(audience: AudienceRegistryItem): number {
  const value = audience.effectiveMemberCount ?? audience.actualMemberCount ?? audience.memberCount ?? audience.expectedCount ?? 0;
  return Math.max(0, Number(value) || 0);
}

function sourceGroupsLabel(audience: AudienceRegistryItem): string {
  const groups = audience.groups
    .map((group) => group.groupName)
    .filter((name) => String(name ?? '').trim());

  if (groups.length > 0) return groups.join(' + ');
  return audience.sourceGroupName ?? '—';
}

function formatNullableId(value: number | null): string {
  return value == null ? '—' : String(value);
}

export default function TableGroups({ groups, loading, selectedFac }: TableGroupsProps) {
  if (loading) {
    return (
      <div className="rounded-lg border border-[var(--app-border)] bg-white/92 py-12 text-center shadow-[var(--app-shadow-lg)]">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
        <p className="mt-3 text-sm font-medium text-[#667a96]">Загрузка составов...</p>
      </div>
    );
  }

  if (selectedFac === null) {
    return (
      <div className="rounded-lg border border-[var(--app-border)] bg-white/92 px-6 py-12 text-center shadow-[var(--app-shadow-lg)]">
        <h3 className="text-xl font-bold text-[#0b2b50]">Факультет не выбран</h3>
        <p className="mt-2 text-sm leading-5 text-[#667a96]">Выберите факультет, чтобы увидеть составы слушателей.</p>
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--app-border)] bg-white/92 px-6 py-12 text-center shadow-[var(--app-shadow-lg)]">
        <h3 className="text-xl font-bold text-[#0b2b50]">Составы не найдены</h3>
        <p className="mt-2 text-sm leading-5 text-[#667a96]">Нет сохраненных составов для выбранных фильтров.</p>
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-lg border border-[var(--app-border)] bg-white/92 shadow-[var(--app-shadow-lg)]">
      <div className="flex items-center justify-between border-b border-[#e8edf3] px-5 py-4">
        <h3 className="text-lg font-bold text-[#0b2b50]">Сохраненные составы</h3>
        <span className="rounded-full bg-[var(--app-gold-soft)] px-3 py-1 text-sm font-bold text-[#a06c00]">Всего: {groups.length}</span>
      </div>

      <div className="max-h-[calc(100vh-360px)] overflow-auto">
        <table className="w-full min-w-[980px] border-collapse">
          <thead className="sticky top-0 z-10 border-b border-[#e8edf3] bg-[#fffdf8]">
            <tr>
              <th className="px-5 py-3 text-left text-xs font-bold uppercase text-[#667a96]">Название</th>
              <th className="px-5 py-3 text-right text-xs font-bold uppercase text-[#667a96]">Студентов</th>
              <th className="px-5 py-3 text-left text-xs font-bold uppercase text-[#667a96]">Год</th>
              <th className="px-5 py-3 text-left text-xs font-bold uppercase text-[#667a96]">Учебный план</th>
              <th className="px-5 py-3 text-left text-xs font-bold uppercase text-[#667a96]">Подплан</th>
              <th className="px-5 py-3 text-left text-xs font-bold uppercase text-[#667a96]">Семестр</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#edf0f4]">
            {groups.map((group) => (
              <tr key={group.id} className="transition-colors hover:bg-[var(--app-accent-hover)]">
                <td className="px-5 py-4 text-sm font-bold text-[#0b2b50]">
                  <div>{group.name}</div>
                  <div className="mt-1 text-xs font-medium lowercase text-[#667a96]">{sourceGroupsLabel(group)}</div>
                </td>
                <td className="px-5 py-4 text-right text-sm font-bold text-[#0b2b50] whitespace-nowrap">{audienceStudentCount(group)}</td>
                <td className="px-5 py-4 text-sm text-[#475569] whitespace-nowrap">{group.yearEnter ?? 'без привязки'}</td>
                <td className="px-5 py-4 text-sm text-[#475569] whitespace-nowrap">{formatNullableId(group.educPlanId)}</td>
                <td className="px-5 py-4 text-sm text-[#475569] whitespace-nowrap">{formatNullableId(group.subPlanId)}</td>
                <td className="px-5 py-4 text-sm text-[#475569] whitespace-nowrap">{formatNullableId(group.numTerm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
