import Link from 'next/link';
import { BarChart3, BookOpen, Building2, CalendarDays, Users } from 'lucide-react';
import AppShell from '@/components/AppShell';

const modules = [
  {
    href: '/groups',
    title: 'Группы',
    description: 'Управление составами студентов',
    icon: Users
  },
  {
    href: '/schedule/timetable',
    title: 'Расписание',
    description: 'Формирование и ведение расписания',
    icon: CalendarDays
  },
  {
    href: '/audfond',
    title: 'Аудиторный фонд',
    description: 'Управление аудиториями и корпусами',
    icon: Building2
  },
  {
    href: '/educplans',
    title: 'Учебные планы',
    description: 'Просмотр и анализ учебных планов',
    icon: BookOpen
  }
]

const stats = [
  { label: 'Next.js', value: '16.x' },
  { label: 'React', value: '19.1.0' },
  { label: 'TypeScript', value: '5+' },
  { label: 'TailwindCSS', value: '4' }
]

export default function Home() {
  return (
    <AppShell mainClassName="px-6 py-10">
      <section className="mb-8">
        <h2 className="text-4xl font-bold leading-tight text-[#0b2b50]">
          Система управления расписанием
        </h2>
        <p className="mt-3 max-w-2xl text-lg leading-7 text-[#667a96]">
          Единая рабочая среда для управления учебным процессом
        </p>
      </section>

      <section className="grid gap-7 md:grid-cols-2 xl:grid-cols-4" aria-label="Разделы системы">
        {modules.map(({ href, title, description, icon: Icon }) => (
          <Link key={href} href={href} className="app-module-card app-focus-ring group">
            <span className="app-module-card-icon">
              <Icon aria-hidden="true" size={32} strokeWidth={1.8} />
            </span>
            <span className="mt-8 block text-xl font-bold text-[#0b2b50]">{title}</span>
            <span className="mt-2 block text-sm leading-6 text-[#667a96]">{description}</span>
            <span className="app-module-card-arrow" aria-hidden="true">→</span>
          </Link>
        ))}
      </section>

      <section className="mt-8 rounded-lg border border-[var(--app-border)] bg-white/90 p-6 shadow-[var(--app-shadow-lg)]" aria-labelledby="system-stats-title">
        <div className="mb-5 flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-[var(--app-gold-soft)] text-[#a06c00]">
            <BarChart3 aria-hidden="true" size={24} strokeWidth={1.8} />
          </span>
          <h3 id="system-stats-title" className="text-xl font-bold leading-7 text-[#0b2b50]">
            Статистика системы
          </h3>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map(({ label, value }) => (
            <div key={label} className="rounded-lg border border-[#edf0f4] bg-white px-5 py-4 shadow-sm">
              <div className="text-sm font-medium leading-5 text-[#667a96]">{label}</div>
              <div className="mt-1 text-lg font-bold leading-7 text-[#0b2b50]">{value}</div>
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
