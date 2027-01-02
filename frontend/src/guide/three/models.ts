/** モデルのファイルの名前（model.gltf・model.bin・絵）ごとの、配るときの URL */
export type ModelFiles = Readonly<Record<string, string>>

/** モデルは、公開用の組み立てでだけ差し込む。このリポジトリには入れない */
const FILES = import.meta.glob<string>('./models/*/*.{gltf,bin,webp}', {
  query: '?url&no-inline',
  import: 'default',
  eager: true
})

/** 差し込んだモデル。なければ undefined */
export function modelFiles(id: string): ModelFiles | undefined {
  const folder = `./models/${id}/`
  const files = Object.entries(FILES).flatMap(([path, url]) =>
    path.startsWith(folder) ? [[path.slice(folder.length), url] as const] : []
  )
  return files.some(([name]) => name === 'model.gltf') ? Object.fromEntries(files) : undefined
}
