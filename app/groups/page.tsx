'use client';

import { useMemo, useState, useEffect } from 'react';
import { getGroups, type GroupData } from './actions';
import { fetchEducPlanDictionaries, type EducPlanDictionaryOption } from '@/app/educplans/actions';
import AppShell from '@/components/AppShell';
import { FACULTY_CHANGED_EVENT, loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession';
import GroupEditorModal from './GroupEditorModal';
import TableGroups from './TableGroups';

function normalizeFilterText(value: string): string {
  return value.trim().toLocaleLowerCase('ru-RU');
}

export default function GroupsPage() {
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null);
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [groups, setGroups] = useState<GroupData[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [educLevelFilter, setEducLevelFilter] = useState<string>('');
  const [formEducFilter, setFormEducFilter] = useState<string>('');
  const [educLevelOptions, setEducLevelOptions] = useState<EducPlanDictionaryOption[]>([]);
  const [formEducOptions, setFormEducOptions] = useState<EducPlanDictionaryOption[]>([]);
  const [groupEditorState, setGroupEditorState] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    group: GroupData | null;
  }>({
    isOpen: false,
    mode: 'create',
    group: null
  });

  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  const selectedEducLevelLabel = educLevelOptions.find((option) => option.value === educLevelFilter)?.label ?? '';
  const selectedFormEducLabel = formEducOptions.find((option) => option.value === formEducFilter)?.label ?? '';

  const filteredGroups = useMemo(() => {
    return groups.filter((group) => {
      const educLevel = normalizeFilterText(group.Тип ?? '');
      const formEduc = normalizeFilterText(group.Форма ?? '');
      return (
        (!selectedEducLevelLabel || educLevel === normalizeFilterText(selectedEducLevelLabel)) &&
        (!selectedFormEducLabel || formEduc === normalizeFilterText(selectedFormEducLabel))
      );
    });
  }, [groups, selectedEducLevelLabel, selectedFormEducLabel]);

  useEffect(() => {
    setSelectedFaculty(loadFacultyFromSession());

    const handleFacultyChanged = () => {
      setSelectedFaculty(loadFacultyFromSession());
    };

    window.addEventListener(FACULTY_CHANGED_EVENT, handleFacultyChanged);
    window.addEventListener('storage', handleFacultyChanged);

    return () => {
      window.removeEventListener(FACULTY_CHANGED_EVENT, handleFacultyChanged);
      window.removeEventListener('storage', handleFacultyChanged);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetchEducPlanDictionaries()
      .then((dictionaries) => {
        if (cancelled) return;
        setEducLevelOptions(dictionaries.educLevels);
        setFormEducOptions(dictionaries.educForms);
      })
      .catch(() => {
        if (cancelled) return;
        setEducLevelOptions([]);
        setFormEducOptions([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedFaculty) {
      setGroups([]);
      return;
    }

    const loadGroups = async () => {
      setLoading(true);
      try {
        const groupsData = await getGroups(selectedFaculty.id, year);
        setGroups(groupsData);
      } catch (error) {
        console.error('Ошибка загрузки групп:', error);
        setGroups([]);
      } finally {
        setLoading(false);
      }
    };

    loadGroups();
  }, [selectedFaculty, year]);

  return (
    <AppShell mainClassName="px-6 py-10">
        <section className="mb-6 rounded-lg border border-[var(--app-border)] bg-white/92 px-6 py-5 shadow-[var(--app-shadow-lg)]">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-start">
            <div className="w-full md:w-[220px]">
              <label htmlFor="year-select" className="mb-2 block text-sm font-bold text-[#0b2b50]">Год поступления</label>
              <select
                id="year-select"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="h-11 w-full rounded-md border border-[#d7dee8] bg-white px-3 text-sm font-semibold text-[#0b2b50] shadow-sm outline-none transition-colors focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20"
              >
                {years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            <div className="w-full md:w-[260px]">
              <label htmlFor="educ-level-select" className="mb-2 block text-sm font-bold text-[#0b2b50]">Уровень образования</label>
              <select
                id="educ-level-select"
                value={educLevelFilter}
                onChange={(e) => setEducLevelFilter(e.target.value)}
                className="h-11 w-full rounded-md border border-[#d7dee8] bg-white px-3 text-sm font-semibold text-[#0b2b50] shadow-sm outline-none transition-colors focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20"
              >
                <option value="">Все</option>
                {educLevelOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>

            <div className="w-full md:w-[240px]">
              <label htmlFor="form-educ-select" className="mb-2 block text-sm font-bold text-[#0b2b50]">Форма обучения</label>
              <select
                id="form-educ-select"
                value={formEducFilter}
                onChange={(e) => setFormEducFilter(e.target.value)}
                className="h-11 w-full rounded-md border border-[#d7dee8] bg-white px-3 text-sm font-semibold text-[#0b2b50] shadow-sm outline-none transition-colors focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20"
              >
                <option value="">Все</option>
                {formEducOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={!selectedFaculty}
              onClick={() => setGroupEditorState({ isOpen: true, mode: 'create', group: null })}
              className="app-focus-ring h-11 w-full rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1] disabled:text-white md:ml-auto md:w-auto"
              title={selectedFaculty ? 'Создать группу' : 'Выберите факультет для создания группы'}
            >
              Создать группу
            </button>
          </div>
        </section>

        <TableGroups
          groups={filteredGroups}
          loading={loading}
          selectedFac={selectedFaculty?.id ?? null}
          onEditGroup={(group) => setGroupEditorState({ isOpen: true, mode: 'edit', group })}
        />

        <GroupEditorModal
          isOpen={groupEditorState.isOpen}
          mode={groupEditorState.mode}
          faculty={selectedFaculty}
          year={year}
          group={groupEditorState.group}
          educLevelOptions={educLevelOptions}
          formEducOptions={formEducOptions}
          onClose={() => setGroupEditorState((current) => ({ ...current, isOpen: false }))}
        />
      </AppShell>
  );
}