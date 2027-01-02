/* アプリの「遊び方」で動かす絵を書き出す。
   使い方: node export_app.mjs <作業の元> <アプリの frontend> [画質=90（lossless なら劣化なし）]
   どの絵を使うかは、アプリの src/guide/fullbody/engine/figure.ts で決まる。
   書き出す先は src/guide/fullbody/parts/ と .env.development.local（どちらも .gitignore 済み）。**絵はこのリポジトリにコミットしない** */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const [src, app, quality = '90'] = process.argv.slice(2)
if (!src || !app) throw new Error('使い方: node export_app.mjs <作業の元> <アプリの frontend> [画質]')
const guide = join(resolve(app), 'src/guide/fullbody'), out = join(guide, 'parts'), env = join(resolve(app), '.env.development.local')
for (const path of [join(out, 'corners.json'), env]) execFileSync('git', ['-C', resolve(app), 'check-ignore', '-q', path])   // コミットの対象になる場所なら、ここで止まる

const figure = new Function(`return ${readFileSync(join(guide, 'engine/figure.ts'), 'utf8').split('FIGURE: Figure = ')[1]}`)()
const { eyes, mouths } = figure.face.painted
const names = [...new Set([...figure.parts.map((p) => p.img), ...Object.values(eyes), ...Object.values(mouths)])].sort()

// 余白を切って書き出す。元の大きさのままだと、読み込みで全面の絵を枚数ぶん展開する。透明度は劣化させない
const CROP = `
import json, sys
from PIL import Image
src, out, quality, *names = sys.argv[1:]
how = dict(lossless=True, exact=True) if quality == 'lossless' else dict(quality=int(quality), alpha_quality=100)
at = {}
for n in names:
    im = Image.open(f'{src}/{n}.webp').convert('RGBA')
    box = im.getchannel('A').getbbox()
    im.crop(box).save(f'{out}/{n}.webp', method=6, **how)
    at[n] = box[:2]
print(json.dumps(at))`
mkdirSync(out, { recursive: true })
const corners = execFileSync('uv', ['run', '--quiet', '--no-project', '--with', 'pillow', 'python', '-I', '-c', CROP, resolve(src, 'art/base1t/parts'), out, quality, ...names], { encoding: 'utf8' })
writeFileSync(join(out, 'corners.json'), corners)
const line = 'VITE_GUIDE_NARU=on', before = existsSync(env) ? readFileSync(env, 'utf8') : ''
if (!before.includes(line)) writeFileSync(env, `${before}${before && !before.endsWith('\n') ? '\n' : ''}${line}\n`)
const extra = readdirSync(out).filter((f) => f !== 'corners.json' && !names.includes(f.replace('.webp', '')))
console.log(`${out}\n絵 ${names.length} 枚 ${Math.round(names.reduce((s, n) => s + statSync(join(out, `${n}.webp`)).size, 0) / 1000)} KB（画質 ${quality}）${extra.length ? `\n使わない絵が残っている: ${extra.join('・')}` : ''}`)
