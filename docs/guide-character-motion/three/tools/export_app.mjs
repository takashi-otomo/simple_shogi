/* アプリの「遊び方」で動かす 3D のモデルを、軽くして書き出す。
   使い方: node export_app.mjs <人物の id> <元の glb> <アプリの frontend> [三角形を残す割合=0.35] [絵の最大 px=1024]
   書き出す先は src/guide/three/models/<id>/ と .env.development.local（どちらも .gitignore 済み）。**モデルはこのリポジトリにコミットしない** */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { snug } from './snug.mjs'

const [id, source, app, ratio = '0.35', size = '1024'] = process.argv.slice(2)
if (!id || !source || !app) throw new Error('使い方: node export_app.mjs <人物の id> <元の glb> <アプリの frontend> [割合] [px]')
if (!/^[a-z]+$/.test(id)) throw new Error('人物の id は、英小文字だけにする')
const out = join(resolve(app), 'src/guide/three/models', id)
const env = join(resolve(app), '.env.development.local')
// コミットの対象になる場所なら、ここで止まる
for (const path of [join(out, 'model.gltf'), env]) execFileSync('git', ['-C', resolve(app), 'check-ignore', '-q', path])

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready])
sharp.concurrency(1)
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const model = await io.read(resolve(source))
const parts = () => model.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives())
const triangles = () => Math.round(parts().reduce((sum, part) => sum + part.getIndices().getCount() / 3, 0))

// 陰影のない材質なので、法線は要らない
for (const part of parts()) for (const shape of [part, ...part.listTargets()]) shape.setAttribute('NORMAL', null)
const before = triangles()
await model.transform(
  prune(),
  dedup(),
  weld(),
  ...(Number(ratio) < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio: Number(ratio), error: 0.004, lockBorder: false })] : [])
)
// 肌と重なりを合わせるので、三角形を減らしたあとに行う
const snugged = snug(model)
await model.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [Number(size), Number(size)], quality: 85, effort: 4 }),
  meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  prune()
)

// 前の書き出しの絵が残ると、使わないのに配ってしまう。自分が書く種類のファイルだけを消す
mkdirSync(out, { recursive: true })
for (const file of readdirSync(out)) if (/\.(gltf|bin|webp)$/.test(file)) rmSync(join(out, file))
// 絵を別のファイルに分ける。1 つにまとめた GLB は、公開のときの CSP に止められて真っ白になる
await io.write(join(out, 'model.gltf'), model)

const line = 'VITE_GUIDE_3D=on'
const kept = existsSync(env) ? readFileSync(env, 'utf8') : ''
if (!kept.includes(line)) writeFileSync(env, `${kept}${kept && !kept.endsWith('\n') ? '\n' : ''}${line}\n`)
const bytes = readdirSync(out).reduce((sum, file) => sum + statSync(join(out, file)).size, 0)
console.log(`${id}: 三角形 ${before} → ${triangles()}・合計 ${(bytes / 1e6).toFixed(2)} MB・肌に沿わせたベルトの点 ${snugged}`)
if (bytes > 3e6) console.log('3 MB を超えている。割合か、絵の大きさを下げる')
