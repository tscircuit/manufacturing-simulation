/** Rebuild a board GLB from the pinned circuit.json; requires circuit-json-to-gltf@0.0.143. */
import { readFileSync, writeFileSync } from "node:fs"
const [input, output] = process.argv.slice(2)
if (!input || !output)
  throw new Error(
    "Usage: node scripts/export-desktop-board-cad.mjs circuit.json output.glb",
  )
const { convertCircuitJsonTo3D, convertSceneToGLTF } = await import(
  process.env.CIRCUIT_JSON_TO_GLTF_MODULE ?? "circuit-json-to-gltf"
)
const nativeFetch = globalThis.fetch,
  requests = new Map()
globalThis.fetch = async (input, init) => {
  let url = String(input)
  // Preserve EasyEDA UUIDs. The legacy API URL for the carrier socket is no longer served;
  // resolve the same published asset from the board's pinned build release.
  if (
    url.includes("api.tscircuit.com/package_files/download") &&
    url.includes("module-socket.obj")
  )
    url =
      "https://registry-api.tscircuit.com/package_files/download?package_release_id=9eab874f-0a4e-4a13-ba74-98774c61bcf3&file_path=assets%2F3d%2Fmodule-socket.obj"
  let response
  try {
    response = await nativeFetch(url, init)
  } catch (error) {
    if (!url.includes("modelcdn.tscircuit.com/easyeda_models")) throw error
  }
  if (
    (!response || !response.ok) &&
    url.includes("modelcdn.tscircuit.com/easyeda_models")
  ) {
    const uuid = new URL(url).searchParams.get("uuid")
    if (!uuid) throw new Error(`Missing CAD UUID: ${url}`)
    url = "https://modules.easyeda.com/3dmodel/" + uuid
    response = await nativeFetch(url, init)
  }
  if (!response?.ok)
    throw new Error(`CAD asset failed: ${url} HTTP ${response?.status}`)
  requests.set(url, response.status)
  return response
}
const data = JSON.parse(readFileSync(input, "utf8"))
const scene = await convertCircuitJsonTo3D(data, {
  renderBoardTextures: false,
  boardDrillQuality: "high",
})
writeFileSync(
  output,
  Buffer.from(await convertSceneToGLTF(scene, { binary: true })),
)
writeFileSync(
  output + ".fetches.json",
  JSON.stringify([...requests], null, 2) + "\n",
)
console.log(
  `Exported ${scene.boxes.length} CAD objects; textures omitted, referenced meshes retained.`,
)
