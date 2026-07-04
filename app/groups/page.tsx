'use client';

import { useState, useEffect } from 'react';
import { getGroups, type Faculty, type GroupData } from './actions';
import AppShell from '@/components/AppShell';
import FacultyPicker from '@/components/modals/FacultyPicker';
import { loadFacultyFromSession, saveFacultyToSession, type SelectedFaculty } from '@/lib/facultySession';
import TableGroups from './TableGroups';

export default function GroupsPage() {
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null);
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [isFacultyModalOpen, setIsFacultyModalOpen] = useState<boolean>(false);
  const [groups, setGroups] = useState<GroupData[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  useEffect(() => {
    setSelectedFaculty(loadFacultyFromSession());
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

  const handleFacultySelect = (faculty: Faculty) => {
    saveFacultyToSession(faculty);
    setSelectedFaculty({ id: faculty.Nfirm, name: faculty.Firm_Name });
    setIsFacultyModalOpen(false);
  };

  return (
    <>
      <AppShell mainClassName="px-6 py-10">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-4xl font-bold leading-tight text-[#0b2b50]">Группы студентов</h2>
            {selectedFaculty && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm leading-5 text-[#667a96]">
                <button
                  type="button"
                  onClick={() => setIsFacultyModalOpen(true)}
                  className="app-focus-ring inline-flex h-9 items-center rounded-md border border-[var(--app-border)] bg-white px-3 text-sm font-bold uppercase text-[#0b2b50] shadow-sm transition-colors hover:bg-[var(--app-gold-soft)]"
                  title="Сменить факультет"
                >
                  {selectedFaculty.name}
                </button>
                <span>NFirm: {selectedFaculty.id}</span>
              </div>
            )}
          </div>
        </div>

        <section className="mb-6 rounded-lg border border-[var(--app-border)] bg-white/92 px-6 py-5 shadow-[var(--app-shadow-lg)]">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0 flex-1">
              <label className="mb-2 block text-sm font-bold text-[#0b2b50]">Факультет</label>
              <button
                type="button"
                onClick={() => setIsFacultyModalOpen(true)}
                className="app-focus-ring flex h-11 w-full max-w-[560px] items-center justify-between rounded-md border border-[#d7dee8] bg-white px-3 text-left text-sm font-semibold text-[#0b2b50] shadow-sm transition-colors hover:bg-[var(--app-gold-soft)]"
              >
                <span className="truncate">{selectedFaculty?.name || 'Выберите факультет'}</span>
                <span className="ml-3 text-xs font-bold text-[#a06c00]">Сменить</span>
              </button>
            </div>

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
          </div>
        </section>

        <TableGroups groups={groups} loading={loading} selectedFac={selectedFaculty?.id ?? null} />
      </AppShell>

      <FacultyPicker
        isOpen={isFacultyModalOpen}
        onClose={() => setIsFacultyModalOpen(false)}
        onSelect={handleFacultySelect}
        selectedFacName={selectedFaculty?.name || ''}
      />
    </>
  );
}