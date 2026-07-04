type AppFooterProps = {
  contentWidthClassName?: string
}

export default function AppFooter({ contentWidthClassName = 'max-w-[1120px]' }: AppFooterProps) {
  return (
    <footer className="app-shell-footer">
      <div className={`app-shell-footer-inner mx-auto flex w-full ${contentWidthClassName} flex-col gap-2 px-6 py-5 sm:flex-row sm:items-center sm:justify-between`}>
        <span className="app-shell-footer-copy flex items-center gap-3">
          <img src="/images/logo/znak-NIVC-110x100.jpg" alt="Логотип НИВЦ МГУ" className="h-9 w-10 object-contain" />
          <span>© 2025 НИВЦ МГУ имени М.В. Ломоносова</span>
        </span>
        <span className="app-shell-footer-product">АИС &laquo;Расписание&raquo;</span>
      </div>
    </footer>
  )
}