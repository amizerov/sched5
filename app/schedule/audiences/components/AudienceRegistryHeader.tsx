'use client'

type AudienceRegistryHeaderProps = {
  onCreate: () => void
}

export default function AudienceRegistryHeader({ onCreate }: AudienceRegistryHeaderProps) {
  return (
    <div data-audience-registry-header className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="[&>h1:nth-of-type(2)]:hidden [&>p:nth-of-type(2)]:hidden">
        <h1 className="text-2xl font-bold">Реестр составов</h1>
        <p className="mt-1 max-w-2xl text-sm text-[#64748b]">
          Основной способ создания состава — из формы серии занятий при выборе групп слушателей. Здесь можно просмотреть и вручную поправить уже созданные составы.
        </p>
        <h1 className="text-2xl font-bold">Составы слушателей</h1>
        <p className="mt-1 text-sm text-[#64748b]">
          Редактор групп, подгрупп, потоков и индивидуальных составов
        </p>
      </div>

      <button
        type="button"
        onClick={onCreate}
        className="cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-4 py-2 text-sm font-semibold text-[#020817] shadow-sm hover:bg-[#f8fafc]"
      >
        Ручной состав
      </button>

      <button type="button" onClick={onCreate} className="hidden">
        Новый состав
      </button>
    </div>
  )
}
