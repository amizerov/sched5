'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import { listAudienceRegistryAction, listAudienceRegistryYearsAction } from './actions';
import { fetchEducPlanDictionaries, type EducPlanDictionaryOption } from '@/app/educplans/actions';
import AppShell from '@/components/AppShell';
import { FACULTY_CHANGED_EVENT, loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession';
import type { AudienceRegistryItem } from '@/lib/audienceTypes';
import TableGroups from './TableGroups';

function parseOptionalNumber(value: string): number | null {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

const FILTERS_STORAGE_KEY = 'sched5.groups.audienceRegistryFilters.v1';

type StoredFilters = {
  yearFilter?: number | null;
  educLevelFilter?: string;
  formEducFilter?: string;
};

function parseStoredYearFilter(value: unknown): number | null {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function loadStoredFilters(): StoredFilters {
  if (typeof window === 'undefined') return {};

  try {
    const rawValue = window.localStorage.getItem(FILTERS_STORAGE_KEY);
    if (!rawValue) return {};

    const parsed = JSON.parse(rawValue) as StoredFilters;
    return {
      yearFilter: parseStoredYearFilter(parsed.yearFilter),
      educLevelFilter: typeof parsed.educLevelFilter === 'string' ? parsed.educLevelFilter : '',
      formEducFilter: typeof parsed.formEducFilter === 'string' ? parsed.formEducFilter : ''
    };
  } catch {
    return {};
  }
}

export default function GroupsPage() {
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null);
  const [yearFilter, setYearFilter] = useState<number | null>(null);
  const [yearOptions, setYearOptions] = useState<number[]>([]);
  const [yearsLoading, setYearsLoading] = useState(false);
  const [audiences, setAudiences] = useState<AudienceRegistryItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [educLevelFilter, setEducLevelFilter] = useState<string>('');
  const [formEducFilter, setFormEducFilter] = useState<string>('');
  const [educLevelOptions, setEducLevelOptions] = useState<EducPlanDictionaryOption[]>([]);
  const [formEducOptions, setFormEducOptions] = useState<EducPlanDictionaryOption[]>([]);
  const [filtersLoaded, setFiltersLoaded] = useState(false);

  useEffect(() => {
    const storedFilters = loadStoredFilters();
    if (storedFilters.yearFilter !== undefined) setYearFilter(storedFilters.yearFilter);
    if (storedFilters.educLevelFilter !== undefined) setEducLevelFilter(storedFilters.educLevelFilter);
    if (storedFilters.formEducFilter !== undefined) setFormEducFilter(storedFilters.formEducFilter);
    setFiltersLoaded(true);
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
    if (!selectedFaculty) {
      setYearOptions([]);
      setYearFilter(null);
      return;
    }

    let cancelled = false;
    setYearsLoading(true);

    listAudienceRegistryYearsAction(selectedFaculty.id)
      .then((years) => {
        if (cancelled) return;
        setYearOptions(years);
        setYearFilter((current) => {
          if (current && years.includes(current)) return current;
          return years[0] ?? null;
        });
      })
      .catch(() => {
        if (cancelled) return;
        setYearOptions([]);
        setYearFilter(null);
      })
      .finally(() => {
        if (!cancelled) setYearsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedFaculty]);

  useEffect(() => {
    if (!filtersLoaded) return;

    try {
      window.localStorage.setItem(
        FILTERS_STORAGE_KEY,
        JSON.stringify({
          yearFilter,
          educLevelFilter,
          formEducFilter
        })
      );
    } catch {
      // UI filters are a convenience; ignore storage quota/private-mode failures.
    }
  }, [educLevelFilter, filtersLoaded, formEducFilter, yearFilter]);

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
      setAudiences([]);
      return;
    }

    if (yearsLoading || yearFilter == null) {
      setAudiences([]);
      return;
    }

    let cancelled = false;
    setLoading(true);

    listAudienceRegistryAction({
      facultyId: selectedFaculty.id,
      yearEnter: yearFilter,
      educationLevelId: parseOptionalNumber(educLevelFilter),
      educationFormId: parseOptionalNumber(formEducFilter)
    })
      .then((items) => {
        if (!cancelled) setAudiences(items);
      })
      .catch((error) => {
        console.error('Ошибка загрузки составов занятий:', error);
        if (!cancelled) setAudiences([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [educLevelFilter, formEducFilter, selectedFaculty, yearFilter, yearsLoading]);

  return (
    <AppShell mainClassName="px-6 py-8">
      <div className="mb-5">
        <h2 className="text-2xl font-bold text-[#0b2b50]">Составы слушателей</h2>
        <p className="mt-1 text-sm font-semibold text-[#667a96]">
          Группы, подгруппы, потоки и индивидуальные составы, используемые в расписании
        </p>
      </div>

      <section className="mb-6 rounded-lg border border-[var(--app-border)] bg-white/92 px-6 py-5 shadow-[var(--app-shadow-lg)]">
        <div className="grid gap-4 lg:grid-cols-[180px_220px_220px_1fr_auto] lg:items-end">
          <div>
            <label htmlFor="year-select" className="mb-2 block text-sm font-bold text-[#0b2b50]">Год поступления</label>
            <select
              id="year-select"
              value={yearFilter == null ? '' : String(yearFilter)}
              onChange={(event) => setYearFilter(Number(event.target.value))}
              disabled={yearOptions.length === 0}
              className="h-11 w-full rounded-md border border-[#d7dee8] bg-white px-3 text-sm font-semibold text-[#0b2b50] shadow-sm outline-none transition-colors focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20"
            >
              {yearOptions.length === 0 ? <option value="">Нет годов</option> : null}
              {yearOptions.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="educ-level-select" className="mb-2 block text-sm font-bold text-[#0b2b50]">Уровень образования</label>
            <select
              id="educ-level-select"
              value={educLevelFilter}
              onChange={(event) => setEducLevelFilter(event.target.value)}
              className="h-11 w-full rounded-md border border-[#d7dee8] bg-white px-3 text-sm font-semibold text-[#0b2b50] shadow-sm outline-none transition-colors focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20"
            >
              <option value="">Все</option>
              {educLevelOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="form-educ-select" className="mb-2 block text-sm font-bold text-[#0b2b50]">Форма обучения</label>
            <select
              id="form-educ-select"
              value={formEducFilter}
              onChange={(event) => setFormEducFilter(event.target.value)}
              className="h-11 w-full rounded-md border border-[#d7dee8] bg-white px-3 text-sm font-semibold text-[#0b2b50] shadow-sm outline-none transition-colors focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20"
            >
              <option value="">Все</option>
              {formEducOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>

          <div />

          <Link
            href="/schedule/audiences/new"
            className="app-focus-ring inline-flex h-11 items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d]"
          >
            Создать состав
          </Link>
        </div>
      </section>

      <TableGroups
        groups={audiences}
        loading={loading}
        selectedFac={selectedFaculty?.id ?? null}
      />
    </AppShell>
  );
}
