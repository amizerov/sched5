export default function MaxAppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-app">
      <div className="max-app-frame">{children}</div>
    </div>
  )
}
