/* アプリの「遊び方」で動かすために、仕組みと絵を、手元だけの置き場所へ書き出す。
   使い方: node export_app.mjs <作業の元> <worktree の frontend> [人物の名前=base1t] [姿=base]
   書き出す先は frontend/guide-fullbody.local/ と .env.development.local（どちらも .gitignore 済み）。
   **権利の確認が済むまで、書き出したものをコミットしない・配らない** */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const [src, app, name = 'base1t', look = 'base'] = process.argv.slice(2)
if (!src || !app) throw new Error('使い方: node export_app.mjs <作業の元> <worktree の frontend> [人物] [姿]')
const out = join(resolve(app), 'guide-fullbody.local')
const env = join(resolve(app), '.env.development.local')
for (const path of [join(out, 'rig.mjs'), env]) execFileSync('git', ['-C', resolve(app), 'check-ignore', '-q', path])   // コミットの対象になる場所なら、ここで止まる

const read = (...path) => readFileSync(join(src, ...path), 'utf8')
const rig = read('rig', 'rig.js'), swayCode = read('rig', 'sway.js'), all = JSON.parse(read('rig', `avatar.${name}.json`))
// 着せ替えは、1 つの姿だけを組み立てておく。組み立て方は見本と同じ dress を使う
const dress = new Function('requestAnimationFrame', `${rig}\nreturn dress`)(() => 0)
const av = dress(all, Object.fromEntries(Object.keys(all.wardrobe ?? {}).map((slot) => [slot, look])))
for (const key of ['looks', 'cut', 'tints']) delete av[key]
for (const key of ['choices', 'volumes', 'conditions']) delete av.sway[key]
av.sway.drawn = av.sway.data
av.name = '案内役'

const painted = av.face.painted ?? {}
const names = [...new Set([...av.parts.map((p) => p.img), 'closed', 'smile', ...Object.values(painted.eyes ?? {}), ...Object.values(painted.mouth?.use ?? {})])]
const images = names.filter((n) => existsSync(join(src, 'art', name, 'parts', `${n}.webp`)))
const lost = av.parts.filter((p) => !images.includes(p.img)).map((p) => p.img)
if (lost.length) throw new Error(`絵がない: ${lost.join('・')}`)

// 余白を切って書き出す。元の大きさのままだと、読み込みで全面の絵を 23 枚ぶん展開する（画素は変えない。可逆の WebP）
const CROP = `
import json, sys
from PIL import Image
src, out, *names = sys.argv[1:]
at = {}
for n in names:
    im = Image.open(f'{src}/{n}.webp').convert('RGBA')
    box = im.getchannel('A').getbbox()
    im.crop(box).save(f'{out}/{n}.webp', lossless=True, exact=True, method=4)
    at[n] = box[:2]
print(json.dumps(at))`

const short = (o) => typeof o === 'number' ? (Number.isInteger(o) ? o : +o.toPrecision(7)) : Array.isArray(o) ? o.map(short) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, short(v)])) : o
const data = short(JSON.parse(read('third_party', 'natupy', 'data', `${av.sway.data}.json`)))

mkdirSync(out, { recursive: true })
av.crops = JSON.parse(execFileSync('uv', ['run', '--quiet', '--no-project', '--with', 'pillow', 'python', '-I', '-c', CROP, resolve(src, 'art', name, 'parts'), out, ...images], { encoding: 'utf8' }))
writeFileSync(join(out, 'rig.mjs'), `// export_app.mjs が書き出したもの。直すときは、元の rig.js を直して書き出し直す
const AVATAR = ${JSON.stringify(av)}
const IMAGES = Object.fromEntries(${JSON.stringify(images)}.map((n) => [n, \`/guide-fullbody.local/\${n}.webp\`]))
const SWAY_DATA = ${JSON.stringify({ [av.sway.data]: data })}
${swayCode}
${rig}
export const preload = () => loadAvatar(AVATAR, IMAGES)
export async function create(canvas, views) {
  Object.assign(AVATAR.views, views)
  const avatar = new Avatar(canvas, AVATAR, IMAGES, { view: 'bust' })
  await avatar.ready
  return avatar
}
`)
const line = 'VITE_GUIDE_FULLBODY=on', before = existsSync(env) ? readFileSync(env, 'utf8') : ''
if (!before.includes(line)) writeFileSync(env, `${before}${before && !before.endsWith('\n') ? '\n' : ''}${line}\n`)
const kb = (f) => Math.round(statSync(join(out, f)).size / 1024)
console.log(`${out}\n姿 ${look}、パーツ ${av.parts.length}、絵 ${images.length} 枚 ${images.reduce((s, n) => s + kb(`${n}.webp`), 0)} KB、仕組みと数値 ${kb('rig.mjs')} KB`)
