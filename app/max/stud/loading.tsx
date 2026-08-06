export default function MaxStudentScheduleLoading() {
  return (
    <main className="max-student-page" aria-busy="true" aria-label="Загрузка расписания">
      <header className="max-student-header max-loading-header">
        <div className="max-skeleton max-skeleton-short" />
        <div className="max-skeleton max-skeleton-title" />
        <div className="max-skeleton max-skeleton-tabs" />
      </header>
      <div className="max-schedule-content">
        <div className="max-skeleton max-skeleton-day" />
        {[0, 1, 2].map((item) => <div key={item} className="max-skeleton max-skeleton-lesson" />)}
      </div>
      <span className="max-sr-only">Расписание загружается</span>
    </main>
  )
}
