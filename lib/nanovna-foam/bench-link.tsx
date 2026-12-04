export function BenchLink({
  page,
  children,
}: {
  page: "nanovna-foam" | "nanovna-foam-plates"
  children: string
}) {
  const query = window.location.pathname.endsWith("/renderer.html")
    ? new URLSearchParams({
        fixtureId: JSON.stringify({ path: `pages/${page}.page.tsx` }),
        locked: "true",
      })
    : new URLSearchParams({ line: page })
  return (
    <a className="nv-bench-link" href={`?${query}`} target="_top">
      {children} →
    </a>
  )
}
