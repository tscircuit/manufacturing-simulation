/** Cosmos exports use their renderer page; standalone Vite uses its line selector. */
export function emissionsPageLink(
  line: "office-emissions" | "office-bench" | "calibration",
) {
  if (
    !window.location.pathname.endsWith("/renderer.html") &&
    !new URLSearchParams(window.location.search).has("fixtureId")
  )
    return "?line=" + line
  const fixture = line === "calibration" ? "receiver-calibration" : line
  return (
    "./renderer.html?" +
    new URLSearchParams({
      fixtureId: JSON.stringify({
        path: "pages/manufacturing-simulation-" + fixture + ".page.tsx",
      }),
      locked: "true",
    })
  )
}
