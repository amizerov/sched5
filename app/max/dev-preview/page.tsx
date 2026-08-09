import { notFound } from 'next/navigation'
import { TeacherAvatar } from '@/components/max/TeacherAvatar'

export default function MaxDevPreviewPage() {
  if (process.env.NODE_ENV === 'production') notFound()

  return (
    <main className="max-icon-preview">
      <section className="max-icon-preview-panel">
        <div>
          <p className="max-icon-preview-kicker">Локальное превью</p>
          <h1>Иконка преподавателя</h1>
          <p className="max-icon-preview-description">
            Мужская, женская и нейтральная версии в рабочем размере и в увеличенном виде.
          </p>
        </div>

        <div className="max-icon-preview-variants">
          <article className="max-icon-preview-variant">
            <h2>Мужская</h2>
            <div className="max-icon-preview-sample max-lesson-details">
              <p className="max-teacher-row">
                <TeacherAvatar sexId={1} sexName="Мужской" sexShort="М" />
                <span>Иванов И. И.</span>
              </p>
            </div>
            <div className="max-icon-preview-stage" aria-label="Увеличенная мужская версия иконки преподавателя">
              <TeacherAvatar size={96} sexId={1} sexName="Мужской" sexShort="М" />
            </div>
          </article>

          <article className="max-icon-preview-variant">
            <h2>Женская</h2>
            <div className="max-icon-preview-sample max-lesson-details">
              <p className="max-teacher-row">
                <TeacherAvatar sexId={2} sexName="Женский" sexShort="Ж" />
                <span>Петрова А. В.</span>
              </p>
            </div>
            <div className="max-icon-preview-stage" aria-label="Увеличенная женская версия иконки преподавателя">
              <TeacherAvatar size={96} sexId={2} sexName="Женский" sexShort="Ж" />
            </div>
          </article>

          <article className="max-icon-preview-variant">
            <h2>Нейтральная</h2>
            <div className="max-icon-preview-sample max-lesson-details">
              <p className="max-teacher-row">
                <TeacherAvatar />
                <span>Преподаватель</span>
              </p>
            </div>
            <div className="max-icon-preview-stage" aria-label="Увеличенная нейтральная версия иконки преподавателя">
              <TeacherAvatar size={96} />
            </div>
          </article>
        </div>
      </section>
    </main>
  )
}
