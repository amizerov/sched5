type AppFooterProps = {
  contentWidthClassName?: string
}

export default function AppFooter({ contentWidthClassName = 'max-w-[1120px]' }: AppFooterProps) {
  return (
    <footer className="app-shell-footer">
      <div className={`app-shell-footer-inner mx-auto flex w-full ${contentWidthClassName} flex-col gap-1 px-4 py-5 sm:flex-row sm:items-center sm:justify-between`}>
        <span className="app-shell-footer-copy">© 2025 НИВЦ МГУ имени М.В.Ломоносова</span>
        <span className="app-shell-footer-product">АИС &laquo;Расписание&raquo;</span>
      </div>
    </footer>
  )
}