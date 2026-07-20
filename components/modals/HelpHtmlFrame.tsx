export default function HelpHtmlFrame({ slug, title }: { slug: string; title: string }) {
  return (
    <div className="min-h-0 flex-1 bg-[#f8fafc]">
      <iframe
        src={`/api/help/${slug}`}
        title={title}
        className="h-full w-full border-0 bg-white"
        sandbox="allow-scripts allow-same-origin allow-top-navigation-by-user-activation"
      />
    </div>
  )
}
