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
            Мужская и женская причёски в рабочем размере и в увеличенном виде.
          </p>
        </div>

        <div className="max-icon-preview-variants">
          <article className="max-icon-preview-variant">
            <h2>Мужская</h2>
            <div className="max-icon-preview-sample max-lesson-details">
              <p className="max-teacher-row">
                <TeacherAvatar hairstyle="male" />
                <span>Иванов И. И.</span>
              </p>
            </div>
            <div className="max-icon-preview-stage" aria-label="Увеличенная мужская версия иконки преподавателя">
              <TeacherAvatar avatarSize={96} iconSize={72} hairstyle="male" />
            </div>
          </article>

          <article className="max-icon-preview-variant">
            <h2>Женская</h2>
            <div className="max-icon-preview-sample max-lesson-details">
              <p className="max-teacher-row">
                <TeacherAvatar hairstyle="female" />
                <span>Петрова А. В.</span>
              </p>
            </div>
            <div className="max-icon-preview-stage" aria-label="Увеличенная женская версия иконки преподавателя">
              <TeacherAvatar avatarSize={96} iconSize={72} hairstyle="female" />
            </div>
          </article>
        </div>
      </section>
    </main>
  )
}
