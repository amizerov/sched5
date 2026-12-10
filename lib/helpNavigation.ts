export type HelpDocumentDefinition = {
  id: string
  title: string
  navTitle: string
  file: string
  href: string
  apiSlug?: string
}

export type HelpNavigationGroup = {
  id: string
  title: string
  documents: HelpDocumentDefinition[]
}

export const HELP_NAVIGATION: HelpNavigationGroup[] = [
  {
    id: 'general',
    title: 'Общее',
    documents: [
      { id: 'index', title: 'Документация АИС «Расписание»', navTitle: 'Главная документации', file: 'index.md', href: '/help' },
      { id: 'system-overview', title: 'Технический обзор и архитектура АИС «Расписание»', navTitle: 'Системный обзор', file: 'system-overview.md', href: '/help/system-overview', apiSlug: 'system-overview' },
      { id: 'roadmap', title: 'Дорожная карта развития АИС «Расписание»', navTitle: 'Дорожная карта', file: 'roadmap.md', href: '/help/roadmap' },
      { id: 'domain-model', title: 'Предметный контекст расписания', navTitle: 'Предметный контекст', file: 'schedule-domain-context.md', href: '/help/domain-model' },
      { id: 'database-model', title: 'Заметки о модели данных', navTitle: 'Модель данных', file: 'db-model-notes.md', href: '/help/database-model' }
    ]
  },
  {
    id: 'user-guide',
    title: 'Руководство пользователя',
    documents: [
      { id: 'user-guide', title: 'Руководство пользователя', navTitle: 'Обзор раздела', file: 'user-guide/index.md', href: '/help/user-guide' },
      { id: 'profile', title: 'Профиль и смена пароля', navTitle: 'Профиль и пароль', file: 'user-guide/profile.md', href: '/help/user-guide/profile' },
      { id: 'timetable-list', title: 'Список расписаний факультета', navTitle: 'Список расписаний', file: 'user-guide/timetable-list.md', href: '/help/user-guide/timetable-list', apiSlug: 'timetable-list' },
      { id: 'timetable-editor', title: 'Учебные планы и свойства расписания', navTitle: 'Учебные планы', file: 'user-guide/timetable-editor.md', href: '/help/user-guide/timetable-editor', apiSlug: 'timetable-editor' },
      { id: 'educplans', title: 'Учебные планы факультета', navTitle: 'Учебные планы', file: 'user-guide/educplans.md', href: '/help/user-guide/educplans' },
      { id: 'plan-flows', title: 'Рабочий план: плановые нагрузки учебного плана', navTitle: 'Плановые нагрузки', file: 'user-guide/plan-flows.md', href: '/help/user-guide/plan-flows', apiSlug: 'plan-flows' },
      { id: 'series-editor', title: 'Создание и редактирование занятия', navTitle: 'Редактор занятия', file: 'user-guide/series-editor.md', href: '/help/user-guide/series-editor', apiSlug: 'series-editor' },
      { id: 'bell-schemes', title: 'Справочник схем звонков', navTitle: 'Схемы звонков', file: 'user-guide/bell-schemes.md', href: '/help/user-guide/bell-schemes', apiSlug: 'bell-schemes' },
      { id: 'lesson-editor', title: 'Добавление и редактирование отдельного занятия', navTitle: 'Редактор занятия', file: 'user-guide/lesson-editor.md', href: '/help/user-guide/lesson-editor', apiSlug: 'lesson-editor' },
      { id: 'schedule-board', title: 'Доска фактического расписания', navTitle: 'Доска', file: 'user-guide/schedule-board.md', href: '/help/user-guide/schedule-board', apiSlug: 'schedule-board' },
      { id: 'reports', title: 'Печатная форма расписания', navTitle: 'Печатная форма', file: 'user-guide/reports.md', href: '/help/user-guide/reports', apiSlug: 'reports' },
      { id: 'room-occupancy-report', title: 'Загруженность аудиторий', navTitle: 'Загруженность аудиторий', file: 'user-guide/room-occupancy-report.md', href: '/help/user-guide/room-occupancy-report', apiSlug: 'room-occupancy-report' },
      { id: 'free-room-search', title: 'Поиск свободной аудитории', navTitle: 'Поиск аудитории', file: 'user-guide/free-room-search.md', href: '/help/user-guide/free-room-search', apiSlug: 'free-room-search' },
      { id: 'groups', title: 'Составы слушателей', navTitle: 'Составы слушателей', file: 'user-guide/groups.md', href: '/help/user-guide/groups', apiSlug: 'groups' },
      { id: 'audience-editor', title: 'Редактор состава слушателей', navTitle: 'Редактор состава', file: 'user-guide/audience-editor.md', href: '/help/user-guide/audience-editor', apiSlug: 'audience-editor' },
      { id: 'audience-picker', title: 'Выбор состава слушателей', navTitle: 'Выбор состава', file: 'user-guide/audience-picker.md', href: '/help/user-guide/audience-picker', apiSlug: 'audience-picker' },
      { id: 'teacher-picker', title: 'Как подбираются преподаватели', navTitle: 'Подбор преподавателей', file: 'user-guide/teacher-picker.md', href: '/help/user-guide/teacher-picker', apiSlug: 'teacher-picker' },
      { id: 'audfond', title: 'Аудитории здания', navTitle: 'Аудиторный фонд', file: 'user-guide/audfond.md', href: '/help/user-guide/audfond', apiSlug: 'audfond' },
      { id: 'user-administration', title: 'Управление пользователями', navTitle: 'Пользователи', file: 'user-guide/user-administration.md', href: '/help/user-guide/user-administration' },
      { id: 'max-student', title: 'Расписание студента в MAX', navTitle: 'Расписание в MAX', file: 'user-guide/max-student.md', href: '/help/user-guide/max-student' }
    ]
  },
  {
    id: 'architecture',
    title: 'Архитектура',
    documents: [
      { id: 'architecture', title: 'Архитектурная документация', navTitle: 'Обзор раздела', file: 'architecture/index.md', href: '/help/architecture' },
      { id: 'authorization-and-roles', title: 'Авторизация, роли и области ответственности', navTitle: 'Авторизация и роли', file: 'architecture/authorization-and-roles.md', href: '/help/architecture/authorization-and-roles' },
      { id: 'series-template-behavior', title: 'Поведение шаблона занятия и проведений', navTitle: 'Шаблон и проведения', file: 'architecture/series-template-behavior.md', href: '/help/architecture/series-template-behavior' },
      { id: 'audience-education-context', title: 'Учебный контекст состава слушателей', navTitle: 'Учебный контекст составов', file: 'architecture/audience-education-context.md', href: '/help/architecture/audience-education-context' },
      { id: 'autoscheduling-v1', title: 'Автопланирование v1', navTitle: 'Автопланирование v1', file: 'architecture/autoscheduling-v1.md', href: '/help/architecture/autoscheduling-v1' },
      { id: 'group-based-load-coverage', title: 'Покрытие нагрузки по учебным группам', navTitle: 'Покрытие нагрузки по группам', file: 'architecture/group-based-load-coverage.md', href: '/help/architecture/group-based-load-coverage' }
    ]
  },
  {
    id: 'integrations',
    title: 'Интеграции',
    documents: [
      { id: 'integrations-index', title: 'Интеграционный контур', navTitle: 'Обзор интеграций', file: 'integrations/index.md', href: '/help/integrations' },
      { id: 'import-principles', title: 'Принципы импорта данных', navTitle: 'Принципы импорта', file: 'integrations/import-principles.md', href: '/help/integrations/import-principles' },
      { id: 'schedule-interchange-format', title: 'Универсальный формат обмена расписанием', navTitle: 'Формат расписания', file: 'integrations/schedule-interchange-format.md', href: '/help/integrations/schedule-interchange-format' },
      { id: 'max-mini-app', title: 'Студенческое мини-приложение для MAX', navTitle: 'Приложение MAX', file: 'integrations/max-mini-app.md', href: '/help/integrations/max-mini-app' }
    ]
  },
  {
    id: 'operations',
    title: 'Эксплуатация',
    documents: [
      { id: 'operations', title: 'Эксплуатационная документация', navTitle: 'Обзор раздела', file: 'operations/index.md', href: '/help/operations' },
      { id: 'testing', title: 'Как проверяется sched5', navTitle: 'Тестирование и приёмка', file: 'operations/testing.md', href: '/help/operations/testing' }
    ]
  },
  {
    id: 'materials',
    title: 'Материалы',
    documents: [
      { id: 'legacy', title: 'Архивные исходные материалы', navTitle: 'Архивные материалы', file: 'legacy/README.md', href: '/help/legacy' }
    ]
  }
]

export const HELP_DOCUMENTS = HELP_NAVIGATION.flatMap((group) => group.documents)

export function findHelpDocumentById(id: string): HelpDocumentDefinition | undefined {
  return HELP_DOCUMENTS.find((document) => document.id === id)
}

export function findHelpDocumentByApiSlug(slug: string): HelpDocumentDefinition | undefined {
  return HELP_DOCUMENTS.find((document) => document.apiSlug === slug)
}

export function findHelpDocumentByRoute(route: string): HelpDocumentDefinition | undefined {
  const normalizedRoute = route === '' ? '/help' : `/help/${route.replace(/^\/+|\/+$/g, '')}`
  return HELP_DOCUMENTS.find((document) => document.href === normalizedRoute)
}

export function normalizeDocumentPath(value: string): string {
  const result: string[] = []
  for (const part of value.replaceAll('\\', '/').split('/')) {
    if (!part || part === '.') continue
    if (part === '..') result.pop()
    else result.push(part)
  }
  return result.join('/')
}

export type HelpDocumentTarget = {
  document: HelpDocumentDefinition
  fragment: string
}

/**
 * Resolves a Markdown document reference. `undefined` means that the link is
 * external, an application route, or contains only a non-document scheme;
 * `null` means that a local Markdown target was requested but is not registered.
 */
export function resolveHelpDocumentTarget(
  document: HelpDocumentDefinition,
  href: string
): HelpDocumentTarget | null | undefined {
  if (/^(?:https?:\/\/|mailto:|tel:)/i.test(href) || href.startsWith('/')) return undefined

  const hashIndex = href.indexOf('#')
  const rawPath = hashIndex >= 0 ? href.slice(0, hashIndex) : href
  const fragment = hashIndex >= 0 ? href.slice(hashIndex + 1) : ''
  if (!rawPath) return { document, fragment }

  const sourceDirectory = document.file.includes('/')
    ? document.file.slice(0, document.file.lastIndexOf('/') + 1)
    : ''
  let targetFile = normalizeDocumentPath(sourceDirectory + rawPath)
  if (targetFile.endsWith('/')) targetFile += 'index.md'
  if (!targetFile.endsWith('.md')) targetFile += '/index.md'

  const target = HELP_DOCUMENTS.find((candidate) => candidate.file === targetFile)
  return target ? { document: target, fragment } : null
}

export function resolveHelpLink(document: HelpDocumentDefinition, href: string): string {
  if (href.startsWith('#')) return href
  const target = resolveHelpDocumentTarget(document, href)
  if (!target) return href
  return `${target.document.href}${target.fragment ? `#${target.fragment}` : ''}`
}
