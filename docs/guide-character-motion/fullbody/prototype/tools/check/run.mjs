#!/usr/bin/env node
/* 全身で動く案内役の見本を、ブラウザー（Playwright）で開いて検査する。
   使い方: node tools/check/run.mjs [見本の URL] [出力先] [--with ほかの検査の.json]… [--src 元のフォルダー] [--name 名前] [--looks 姿,姿] [--no-shots] [--expect 基準の.json]
   出すもの: 出力先に report.json・report.md・姿ごとの写し（PNG）・一覧の絵（sheet-*.png）。1 つでも不合格なら、終了コード 1
   説明: tools/check/README.md */
import { createRequire } from 'node:module'
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url)), V = resolve(HERE, '../..')
const argv = process.argv.slice(2), flag = (k) => { const i = argv.indexOf(k); return i < 0 ? false : (argv.splice(i, 1), true) }
const opt = (k) => { const i = argv.indexOf(k); return i < 0 ? null : argv.splice(i, 2)[1] }
const opts = (k) => { const out = []; for (let v; (v = opt(k)) != null;) out.push(v); return out }
if (flag('--help') || flag('-h')) { console.log((await readFile(fileURLToPath(import.meta.url), 'utf8')).split('*/')[0].replace('#!/usr/bin/env node\n/* ', '')); process.exit(0) }
const WITH = opts('--with'), SRC = opt('--src'), ONLY = opt('--looks')?.split(',') ?? null, NO_SHOTS = flag('--no-shots'), EXPECT = opt('--expect') ?? join(HERE, 'expect.json'), NAME_ARG = opt('--name')
const URL_ = argv[0] ?? 'http://localhost:8791/index-base1t.html'
const NAME = NAME_ARG ?? (/index-([^/]+)\.html/.exec(URL_)?.[1] ?? 'base1t'), OUT = resolve(argv[1] ?? join(V, 'check-out', NAME))
const E = JSON.parse(await readFile(EXPECT, 'utf8'))

/** Playwright は、このフォルダーには入れていない。となりの mesh-avatar-studio のものを借りる（PLAYWRIGHT_FROM で変えられる） */
function playwright() {
  const tried = []
  for (const dir of [process.env.PLAYWRIGHT_FROM, resolve(V, '../mesh-avatar-studio'), HERE].filter(Boolean)) for (const name of ['playwright', '@playwright/test']) {
    try { return createRequire(join(dir, 'package.json'))(name) } catch (e) { tried.push(`${dir}: ${name}`) }
  }
  throw new Error(`Playwright が見つかりません（探した所: ${tried.join(' / ')}）。PLAYWRIGHT_FROM に、node_modules のあるフォルダーを指定してください`)
}

/* ---- 結果をためる ---- */
const checks = [], shots = [], sheets = [], info = { looks: [] }
/** ok: true=合格, false=不合格, null=判定なし（参考の値） */
const add = (group, look, title, value, criterion, ok, note = '') => { checks.push({ source: 'browser', group, look: look ?? '', title, value: String(value), criterion, ok, note }); console.log(`${ok === true ? '合格  ' : ok === false ? '不合格' : '参考  '} ${title}: ${value}`); return ok }
const mm = (v) => `${v.toFixed(2)} mm`, px = (v) => `${v.toFixed(3)} px`
const within = (v, ref) => v >= ref * (1 - E.toleranceRatio) && v <= ref * (1 + E.toleranceRatio)
const range = (ref) => `${ref} mm ±${Math.round(E.toleranceRatio * 100)}%（${(ref * (1 - E.toleranceRatio)).toFixed(1)}〜${(ref * (1 + E.toleranceRatio)).toFixed(1)}）`
const png = async (file, url) => { await mkdir(dirname(file), { recursive: true }); await writeFile(file, Buffer.from(url.split(',')[1], 'base64')) }

await mkdir(OUT, { recursive: true })
const { chromium } = playwright()
const browser = await chromium.launch({ headless: true })
let failed = null
try {
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'no-preference', colorScheme: 'light' })
  // 何度流しても同じ結果になるよう、乱数を決まった並びにし、画面の側の自動の進行（見えている間だけ毎コマ進める）を止める。時間は、検査の側から 1/60 秒ずつ進める
  await context.addInitScript(() => {
    let s = 20270101
    Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
  })
  const page = await context.newPage(), errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}${m.location().url ? ` @ ${m.location().url.slice(0, 120)}` : ''}`) })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url().slice(0, 120)} ${r.failure()?.errorText ?? ''}`))

  // 見本を開く。組み立て直しの途中で壊れて見えることがあるので、少し待って読み直す
  let opened = false, why = ''
  for (let n = 0; n < 3 && !opened; n++) {
    if (n) { errors.length = 0; console.log(`見本が開けない（${why}）。10 秒待って、読み直す`); await new Promise((r) => setTimeout(r, 10000)) }
    try {
      await page.goto(URL_, { waitUntil: 'load', timeout: 60000 })
      await page.waitForFunction(() => { try { return typeof Avatar === 'function' && main instanceof Avatar && Array.isArray(all) && !!AVATAR } catch { return false } }, null, { timeout: 20000 })
      await page.evaluate(() => Promise.all(all.map((a) => a.ready)))
      opened = true
    } catch (e) { why = e.message.split('\n')[0] }
  }
  add('画面', '', '見本が開ける（Avatar と main がある）', opened ? '開けた' : `開けない: ${why}`, '開ける', opened)
  if (!opened) throw new Error(`見本が開けない: ${URL_}`)
  await page.addScriptTag({ path: join(HERE, 'inpage.js') })

  // 見本が、いまの数値・絵・仕組みから組み立てたものか（--src を渡したときだけ）
  if (SRC) {
    const html = await (await fetch(URL_)).text(), stale = []
    for (const f of ['rig/rig.js', 'rig/sway.js']) if (existsSync(join(SRC, f)) && !html.includes(await readFile(join(SRC, f), 'utf8'))) stale.push(f)
    const jf = join(SRC, 'rig', `avatar.${NAME}.json`), canon = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((q) => [q, v[q]])) : v))
    if (existsSync(jf)) { if (canon(JSON.parse(await readFile(jf, 'utf8'))) !== canon(await page.evaluate(() => AVATAR))) stale.push(`rig/avatar.${NAME}.json`) } else stale.push(`rig/avatar.${NAME}.json（無い）`)
    const images = await page.evaluate(() => Object.fromEntries(Object.entries(IMAGES).map(([k, v]) => [k, v.slice(v.indexOf(',') + 1)]))), old = []
    for (const [k, b64] of Object.entries(images)) { const f = join(SRC, 'art', NAME, 'parts', `${k}.webp`); if (!existsSync(f) || (await readFile(f)).toString('base64') !== b64) old.push(k) }
    if (old.length) stale.push(`絵 ${old.length} 枚（${old.slice(0, 6).join('・')}${old.length > 6 ? ' ほか' : ''}）`)
    add('画面', '', '見本が、いまの数値・絵・仕組みから組み立ててある', stale.length ? `古い: ${stale.join('、')}` : `同じ（絵 ${Object.keys(images).length} 枚・数値・rig.js・sway.js）`, '見本の中身が、元のファイルと同じ', !stale.length, stale.length ? 'build.py で組み立て直してから、もう一度流す' : '')
  }

  const looks = (await page.evaluate(() => CHK.looks())).filter((l) => !ONLY || ONLY.includes(l.key))
  info.looks = looks; info.gestures = await page.evaluate(() => Object.keys(GESTURES))
  add('画面', '', '姿（衣装）の一覧が読める', looks.map((l) => `${l.name}（${l.key ?? '-'}）`).join('、') || 'なし', '1 つ以上', looks.length > 0)

  for (const look of looks) {
    const L = `${look.name}（${look.key ?? '-'}）`, dir = look.key ?? 'default'
    console.log(`\n== ${L} ==`)
    try {
      /* 着替え */
      const w = await page.evaluate((k) => CHK.wear(k), look.key)
      const bad = []
      if (w.slots.some(([, v]) => v !== look.key)) bad.push(`枠が替わっていない: ${JSON.stringify(w.look)}`)
      if (w.gotParts.some((g) => g !== w.wantParts)) bad.push('パーツの並びが、選んだ組み合わせと違う')
      if (w.meshes.some((m) => !m)) bad.push('網がない絵がある')
      for (const p of w.parts) { if (!p.image) bad.push(`絵がない: ${p.id}（${p.img}）`); if (!p.vertices) bad.push(`網の頂点が 0: ${p.id}`) }
      if (!w.gl || w.glLost) bad.push('WebGL が使えない'); else if (w.glError) bad.push(`WebGL のエラー ${w.glError}`)
      if (w.how === 'ボタン' && !(w.pressed.length === 1 && w.pressed[0] === look.key)) bad.push(`呼び名のボタンの表示が違う: ${w.pressed.join(',') || 'なし'}`)
      add('着替え', L, '着替えられる（網とパーツがそろう）', bad.length ? bad.join(' / ') : `パーツ ${w.parts.length}、頂点 ${w.N.toLocaleString()}、三角形 ${w.triangles.toLocaleString()}、骨 ${w.bones}、揺れる所 ${w.soft}（${w.how}）`, '選んだ組み合わせのパーツが全部あり、どれにも絵と網がある。3 つの絵（大きい絵・スマホ・PC）がそろう', !bad.length)
      add('着替え', L, '頂点の数が、添字の上限に収まる', w.N.toLocaleString(), `${E.maxVertices.toLocaleString()} 以下（三角形の添字が 16 ビット）`, w.N <= E.maxVertices)
      look.info = { parts: w.parts.map((p) => p.id), N: w.N, triangles: w.triangles, bones: w.bones, soft: w.soft, texture: w.tex, sway: w.sway?.data ?? null, canvas: w.canvas }

      /* 立ち姿が、画面から切れていないか */
      if (w.views.includes('full')) {
        const e = await page.evaluate((a) => CHK.stillEdges('full', a), E.edgeAlpha), n = e.edge.top + e.edge.bottom + e.edge.left + e.edge.right, k = 1 / e.scale, m = e.margin
        add('立ち姿', L, '立ち姿（動き なし・全身）が、画面から切れていない', `端の画素: 上 ${e.edge.top}・下 ${e.edge.bottom}・左 ${e.edge.left}・右 ${e.edge.right}。余白（絵の px）: ${m ? `上 ${(m.top * k).toFixed(0)}・下 ${(m.bottom * k).toFixed(0)}・左 ${(m.left * k).toFixed(0)}・右 ${(m.right * k).toFixed(0)}` : '絵がない'}`, `上下左右の端の 1 列に、不透明な画素（α > ${E.edgeAlpha}）が 0。絵が映っている`, n === 0 && e.pixels > 0)
      } else add('立ち姿', L, '立ち姿が、画面から切れていない', '画角 full がない', '—', null)

      /* 頭と頭の飾りが、上半身・バストアップの上の枠で切れていないか（2027-01-01 に、目の検査で見つかって足した項目） */
      for (const [v, label] of [['half', '上半身'], ['bust', 'バストアップ']]) {
        if (!w.views.includes(v)) continue
        const ed = await page.evaluate(([v, a]) => CHK.stillEdges(v, a), [v, E.edgeAlpha])
        add('立ち姿', L, `立ち姿（${label}）で、頭と頭の飾りが、上の枠で切れていない`, `上の端の画素 ${ed.edge.top}${ed.margin ? `。上の余白 ${(ed.margin.top / ed.scale).toFixed(0)} px（絵の px）` : ''}`, '上の端の 1 列に、不透明な画素が 0', ed.edge.top === 0)
      }

      /* 胸の揺れ */
      if (w.sway) {
        const cond = w.sway.cond, std = w.standard, same = std.volume === E.standard.volume && std.softness === E.standard.softness && std.damping === E.standard.damping && w.tune.volume == std.volume && w.tune.softness === std.softness && w.tune.damping === std.damping && w.tune.cond == null
        add('胸の揺れ', L, '標準の値が、基準を決めたときと同じ', `体積 ${w.tune.volume} mL・柔らかさ ${w.tune.softness}・減衰 ${w.tune.damping}・支え ${cond}${w.tune.cond ? '（手で選んである）' : '（衣装に合わせる）'}`, `体積 ${E.standard.volume} mL・柔らかさ ${E.standard.softness}・減衰 ${E.standard.damping}`, same, same ? '' : '標準を変えたなら、expect.json の基準も測り直す')
        const jump = await page.evaluate(() => CHK.sway('jump')), ref = E.jumpPeakMm[cond]
        if (jump.missing) add('胸の揺れ', L, 'ジャンプで揺れる', '身ぶり jump がない', '—', null)
        else {
          add('胸の揺れ', L, `ジャンプの、表面のずれの最大（支え: ${cond}）`, `${mm(jump.maxMm)}（${jump.atSec.toFixed(2)} 秒）`, ref ? range(ref) : `基準なし（expect.json の jumpPeakMm に ${cond} がない）`, ref ? within(jump.maxMm, ref) : null)
          const o = jump.outOfView; add('胸の揺れ', L, '参考: ジャンプの間に、全身の画角から外へ出る量', `上 ${o.top.toFixed(0)}・左 ${Math.max(0, o.left).toFixed(0)}・右 ${Math.max(0, o.right).toFixed(0)} px（絵の px。網の頂点で測る）`, '判定しない（頂点で頭の上が切れるなら、目で見て決める）', null)
        }
        for (const [g, label, lim] of [['wave', '手を振る', E.waveMaxMm], ['nod', 'うなずく', E.nodMaxMm]]) {
          const r = await page.evaluate((g) => CHK.sway(g), g)
          if (r.missing) add('胸の揺れ', L, `「${label}」では、ほとんど揺れない`, `身ぶり ${g} がない`, '—', null)
          else add('胸の揺れ', L, `「${label}」の、表面のずれの最大`, `${mm(r.maxMm)}（始める前 ${mm(r.beforeMm)}）`, `${lim} mm 未満`, r.maxMm < lim)
        }
        const off = await page.evaluate(() => CHK.swayButton(false)), j0 = await page.evaluate(() => CHK.sway('jump')), on = await page.evaluate(() => CHK.swayButton(true))
        add('胸の揺れ', L, '「胸の揺れ」を切ると、ジャンプの間のどのコマも 0', `最大 ${mm(j0.maxMm)}（${j0.frames} コマ。切: ${off.on.every((v) => !v) ? 'できた' : 'できない'}、入れ直し: ${on.on.every((v) => v) ? 'できた' : 'できない'}）`, '最大が 0 mm。ボタンで切って、入れ直せる', j0.maxMm === 0 && off.on.every((v) => !v) && on.on.every((v) => v))

        /* 体積 */
        const vols = await page.evaluate(() => CHK.volumes())
        if (!vols) add('体積', L, '体積を替えられる', '体積の欄（#vol）がない', '—', null)
        else {
          const ids = [...new Set([0, vols.baseIdx, vols.list.length - 1])], got = []
          for (const i of ids) { const s = await page.evaluate((i) => CHK.setVolume(i), i), r = await page.evaluate(() => CHK.sway('jump')); got.push({ ...s, mm: r.maxMm }) }
          const order = got.every((g, i) => !i || got[i - 1].mm < g.mm)
          add('体積', L, '体積が大きいほど、ジャンプのずれが大きい', got.map((g) => `${g.volume} mL → ${mm(g.mm)}`).join(' < '), `選べる ${vols.list.length} つのうち、最小 < 標準 < 最大 の順`, order && got.length >= 2)
          const refs = E.volumeJumpPeakMm[cond]
          for (const g of got) { const r = refs?.[g.volume]; if (r != null) add('体積', L, `${g.volume} mL のジャンプのずれ（支え: ${cond}）`, mm(g.mm), range(r), within(g.mm, r)) }
          if (!refs) add('体積', L, `体積ごとのずれの大きさ（支え: ${cond}）`, got.map((g) => `${g.volume} mL ${mm(g.mm)}`).join('、'), `基準なし（expect.json の volumeJumpPeakMm に ${cond} がない）`, null)
          const b = await page.evaluate(() => CHK.volumeBase()), back = await page.evaluate(() => CHK.sway('jump')), base = got.find((g) => g.volume === std.volume)
          add('体積', L, '「体積を標準に戻す」で、標準に戻る', `${b.base} mL（表示「${b.text}」、係数 ${b.data}、ジャンプ ${mm(back.maxMm)}）`, `${std.volume} mL に戻り、ジャンプのずれも標準のとき（${mm(base.mm)}）の ±2% 以内`, b.base === std.volume && b.data.startsWith(`${std.volume}_`) && b.text.startsWith(std.volume) && Math.abs(back.maxMm / base.mm - 1) < 0.02, '立ち姿のゆらぎの分だけ、ジャンプのずれは 0.1 mm ほど変わる')
        }
      } else add('胸の揺れ', L, '胸の揺れ', 'この人物には、胸の揺れの数値（sway）がない', '—', null)

      /* 付いて動くパーツと、つなぎ目 */
      const f = await page.evaluate(() => CHK.follow())
      if (!f.items.length) add('付いて動く', L, '付いて動くパーツ（follow）・つなぎ目（joint）', 'この姿には、ない', '—', null)
      for (const it of f.items) {
        const joint = it.kind === 'joint', title = joint ? `つなぎ目: ${it.part} の上の端（y ≤ ${it.jointY[0]}）が、${it.host} と同じ動き` : `${it.part} が、付く先（${it.host}）と同じ動き`
        const crit = `同じ場所の頂点どうしで、重みの差 ${E.weightTol} 以下、位置の差 ${E.followTolPx} px 以下（${f.gestures.join('・')} の全部のコマ）`
        if (!it.hostFound) { add('付いて動く', L, title, `付く先のパーツ ${it.host} が、この姿にない`, crit, false); continue }
        if (!it.pairs) { add('付いて動く', L, title, `同じ場所にある頂点が 0（対象の頂点 ${it.scope}）`, crit, joint ? false : null, joint ? 'つなぎ目の上の端に、付く先と重なる頂点がない。joint.y か、絵の切り方を確かめる' : '付く先の絵の外にだけある。重みは、いちばん近い所から写る'); continue }
        const ok = it.weightDiff <= E.weightTol && it.rigidPx <= E.followTolPx && it.naturalPx <= E.followTolPx
        add('付いて動く', L, title, `重みの差 ${it.weightDiff.toExponential(1)}、骨だけの変形 ${px(it.rigidPx)}、揺れも入れて ${px(it.naturalPx)}（${it.pairs} 組。うち揺れ方が同じ ${it.sameFx} 組）` + (it.ownSwingPx > 0 ? `。自分の揺れがある ${it.pairs - it.sameFx} 組は最大 ${it.ownSwingPx.toFixed(1)} px（判定しない）` : ''), crit, ok, [it.outside ? `付く先の絵の外の頂点 ${it.outside}（比べる相手がない）` : '', !ok ? `最大の所: 骨だけ ${it.rigidAt ?? '-'}、揺れ込み ${it.naturalAt ?? '-'}` : ''].filter(Boolean).join('。'))
      }

      /* 動きの付け方（目・まばたき・息・口・跳ね・笑顔）。姿によらないので、はじめの姿で 1 回だけ測る */
      if (look === looks[0] && E.face) {
        const F = E.face, m = await page.evaluate(() => CHK.faceMotion()), G = '動きの付け方', s2 = (v) => (v == null ? '—' : `${v.toFixed(2)} 秒`), inr = (v, [a, b]) => v != null && v >= a && v <= b
        const b = m.blink
        add(G, '', 'まばたきの間隔が、ばらつく（指数分布）', `平均 ${s2(b.mean)}・ばらつき（標準偏差 ÷ 平均）${b.cv.toFixed(2)}・最短 ${s2(b.min)}・最長 ${s2(b.max)}（${b.seconds} 秒で ${b.count} 回。うち、続けて 2 回が ${b.doubles} 回）`, `平均 ${F.blinkMeanSec[0]}〜${F.blinkMeanSec[1]} 秒、ばらつき ${F.blinkCvMin} 以上（決まった間隔なら 0、指数分布なら 1）`, inr(b.mean, F.blinkMeanSec) && b.cv >= F.blinkCvMin)
        add(G, '', 'まばたきは、速く閉じて、ゆっくり開く', `閉じる ${s2(b.closeSec)}・開く ${s2(b.openSec)}`, `開く時間が、閉じる時間の ${F.blinkOpenRatio} 倍以上`, b.openSec >= b.closeSec * F.blinkOpenRatio)
        const g = m.gaze
        add(G, '', '見る先を変えると、目が先に動き、頭は遅れて追う', `目が 9 割まで ${s2(g.eye90)}・頭が 63% まで ${s2(g.head63)}・頭の行き過ぎ ${(g.headOver * 100).toFixed(1)}%${g.blinked ? '・大きく変えたので、まばたきをはさんだ' : ''}`, `目 ${F.eyeLeadMaxSec} 秒以内、頭 ${F.headLagSec[0]}〜${F.headLagSec[1]} 秒（一次遅れ。行き過ぎ ${F.headOverMax * 100}% 以下）`, g.eye90 != null && g.eye90 <= F.eyeLeadMaxSec && inr(g.head63, F.headLagSec) && g.headOver <= F.headOverMax)
        add(G, '', '目の向きが、見る先への角度と合う（逆正接）', `差の最大 ${m.angle.worstDeg.toFixed(2)} 度（${m.angle.list.length} つの向き）`, `${F.angleTolDeg} 度以下`, m.angle.worstDeg <= F.angleTolDeg)
        const br = m.breath
        add(G, '', '息の周期', `平均 ${s2(br.mean)}（±${br.sd.toFixed(2)}。${br.cycles} 回）・吸う ${s2(br.inhale)}・吐く ${s2(br.exhale)}`, `平均 ${F.breathMeanSec[0]}〜${F.breathMeanSec[1]} 秒（4 秒の前後）`, inr(br.mean, F.breathMeanSec))
        add(G, '', '立ち姿の頭の揺れが、小さく、同じ動きの繰り返しでない', `幅 ${m.idle.headRange.toFixed(2)} 度・5 秒ずらした自分との相関 ${m.idle.repeat5s.toFixed(2)}`, `幅 ${F.idleHeadRangeDeg[0]}〜${F.idleHeadRangeDeg[1]} 度、相関 ${F.idleRepeatMax} 以下（同じ動きの繰り返しなら 1）`, inr(m.idle.headRange, F.idleHeadRangeDeg) && m.idle.repeat5s <= F.idleRepeatMax)
        const h = m.hair.items
        if (!h.length) add(G, '', '垂れる髪が、頭より遅れて付いてくる', 'この姿には、頭から垂れる髪の鎖がない', '—', null)
        else add(G, '', `垂れる髪が、頭より遅れて付いてくる（${m.hair.gesture}）`, h.map((x) => `${x.id}: 中ほど ${(x.mid * 1000).toFixed(0)} ミリ秒・毛先 ${(x.tip * 1000).toFixed(0)} ミリ秒（つけ根の動き ${x.movePx.toFixed(1)} px・行き過ぎ ${(x.over * 100).toFixed(0)}%・相関 ${x.corr.toFixed(2)}）`).join('、'), `つけ根（頭）からの遅れが、0 < 中ほど < 毛先（${F.hairLagSec[0] * 1000}〜${F.hairLagSec[1] * 1000} ミリ秒）。左右で、遅れが違う（位相差）`, h.every((x) => x.mid > 0 && x.mid < x.tip && x.mid >= F.hairLagSec[0] && x.tip <= F.hairLagSec[1]) && (h.length < 2 || new Set(h.map((x) => x.tip.toFixed(4))).size > 1))
        const lp = m.lip
        add(G, '', '口は、速く開いて、ゆっくり閉じる', `開く（9 割まで）${s2(lp.rise)}・閉じる（話し終えてから 1 割まで）${s2(lp.fall)}（${lp.painted ? '描いた口の濃さ' : '口の開き'}。「あ」${s2(lp.speakSec)}）`, `閉じる時間が、開く時間の ${F.lipSlowerRatio} 倍以上`, lp.rise != null && lp.fall != null && lp.fall >= lp.rise * F.lipSlowerRatio)
        add(G, '', '声の大きさと口の開き', '使わない（この案内役は、声を出さない。口の形は、読みがなから決める）', '—', null)
        const hp = m.hop.hops
        add(G, '', `よろこぶ跳ねが、放物線（${m.hop.gesture ?? '身ぶりなし'}）`, hp.map((x, i) => `${i + 1} 回目: 高さ ${x.peakPx.toFixed(1)} px・空中 ${s2(x.air)}・落ち方 ÷ 重力 ${x.gRatio.toFixed(3)}（ばらつき ${x.gSpread.toExponential(1)}）`).join('、') || '跳ねない', `2 回跳ね、2 回目が低い。空中の落ち方が、重力と ${F.hopGravityTol * 100}% 以内で合う`, hp.length === 2 && hp[1].peakPx < hp[0].peakPx && hp.every((x) => Math.abs(x.gRatio - 1) <= F.hopGravityTol && x.gSpread <= F.hopGravityTol))
        const se = m.seri
        if (se) {
          add(G, '', 'せりから飛び出し、着地して終わる', `深さ ${(-se.from).toFixed(0)} px から、床の上 ${se.peak.toFixed(0)} px まで・着地まで ${s2(se.landed)}・落ち方 ÷ 重力 ${se.gRatio.toFixed(3)}`, `床の上 ${F.seriPeakPx[0]}〜${F.seriPeakPx[1]} px、着地まで ${F.seriLandSec[0]}〜${F.seriLandSec[1]} 秒、落ち方が重力と ${F.hopGravityTol * 100}% 以内、終わりに床の上で立っている`, inr(se.peak, F.seriPeakPx) && inr(se.landed, F.seriLandSec) && Math.abs(se.gRatio - 1) <= F.hopGravityTol && se.done)
          add(G, '', '飛び出す前に、前の姿が残らない', `出る瞬間に残っている画素 ${se.stale ?? '—'}`, '0', se.stale === 0)
          add(G, '', '飛び出しが、ジャンプの形になる', `床を離れる前のしゃがみ ${se.crouch.toFixed(0)} px・床に着いてから離れるまで ${s2(se.off - se.onFloor)}・着地の沈み ${se.sink.toFixed(0)} px`, `しゃがみ ${F.seriCrouchPx} px 以上、床を踏む時間 ${F.seriPushSec} 秒以上、着地の沈み ${F.seriSinkPx} px 以上`, se.off != null && se.crouch >= F.seriCrouchPx && se.off - se.onFloor >= F.seriPushSec && se.sink >= F.seriSinkPx)
          add(G, '', '飛び出すときの揺れが、ふつうのジャンプと同じくらい', `胸の揺れの最大 ${se.swayMm.toFixed(1)} mm（身ぶりのジャンプは ${se.jumpSwayMm.toFixed(1)} mm、${(se.swayMm / se.jumpSwayMm).toFixed(2)} 倍）`, `${F.seriSwayRatio} 倍以下`, se.swayMm <= se.jumpSwayMm * F.seriSwayRatio)
          add(G, '', '飛び出す間、画面の左の端で体が切れない', `立っている間（12 秒）のいちばん左より ${se.outLeft.toFixed(1)} px 外`, `${F.seriOutLeftPx} px 以下`, se.outLeft <= F.seriOutLeftPx)
        }
        const ca = m.carry
        if (ca) {
          const by = {}; for (const x of ca.left) (by[x.a] ??= new Set()).add(x.keys.join('・'))
          add(G, '', '身ぶりの途中で次へ替えても、前の身ぶりが残らない', `残った ${ca.left.length} / ${ca.cuts} 通り${ca.left.length ? `（${Object.entries(by).map(([a, s]) => `${a}: ${[...s].slice(0, 2).join(' / ')}`).join('、')}）` : ''}・手を振る途中で替えたあとの、前腕の振れ ${ca.shake.toFixed(1)} 度`, `0 通り、振れ ${F.carryShakeDeg} 度以下`, ca.left.length === 0 && ca.shake <= F.carryShakeDeg)
          add(G, '', '身ぶりを替えた瞬間に、姿勢が飛ばない', `1 コマの動きが、ふつうの身ぶりの最大の ${ca.worst.ratio.toFixed(2)} 倍（${ca.worst.a} → ${ca.worst.b}、${ca.worst.k}）`, `${F.carryJumpRatio} 倍以下`, ca.worst.ratio <= F.carryJumpRatio)
        }
        const sm = m.smile
        add(G, '', '笑顔は、すぐ出して、止めてから、ゆっくり消す（ヒステリシス）', `出る ${s2(sm.on)}・合図をやめてからも濃いまま ${s2(sm.holdAfterRelease)}・消える ${s2(sm.fade)}（合図は ${sm.pressSec} 秒だけ）`, `濃いまま ${F.smileHoldMinSec} 秒以上、消える時間が、出る時間の ${F.smileFadeRatio} 倍以上`, sm.on != null && sm.holdAfterRelease >= F.smileHoldMinSec && sm.fade != null && sm.fade >= sm.on * F.smileFadeRatio)
        add(G, '', '怒から喜へは、時間をかける（感情慣性）。表情の割合の合計は 1 を超えない', `怒 → 喜 ${s2(sm.fromAngry)}（ふつう → 喜は ${s2(sm.on)}）・合計の最大 ${sm.sumMax.toFixed(4)}`, `${F.smileFromAngrySec[0]}〜${F.smileFromAngrySec[1]} 秒で、ふつうからより長い。合計 ${F.moodSumMax} 以下`, inr(sm.fromAngry, F.smileFromAngrySec) && sm.fromAngry > sm.on && sm.sumMax <= F.moodSumMax)
      }

      /* 目で見る用の写し */
      if (!NO_SHOTS) {
        const list = await page.evaluate(() => CHK.prepare())
        await rm(join(OUT, dir), { recursive: true, force: true })
        for (let i = 0; i < list.length; i++) {
          const s = await page.evaluate((i) => CHK.runScene(i), i), file = join(dir, `${String(i + 1).padStart(2, '0')}-${s.id}.png`)
          await png(join(OUT, file), s.url); shots.push({ look: look.key, lookName: look.name, group: s.group, id: s.id, label: s.label, file, state: s.state })
        }
        await page.evaluate(() => CHK.finish())
        const GROUPS = [['stand', '立ち姿（動き なし）'], ['arms', '腕を上げる・ひじを曲げる'], ['motion', '身ぶりの途中'], ['face', '表情とまばたき'], ['zoom', '拡大（動き なし）']]
        for (const [g, title] of GROUPS) {
          const sh = await page.evaluate(([g, t]) => CHK.sheet(g, t), [g, `${look.name}（${look.key ?? '-'}）— ${title}`]); if (!sh) continue
          const file = `sheet-${dir}-${g}.png`; await png(join(OUT, file), sh.url); sheets.push({ look: look.key, lookName: look.name, group: g, title, file, count: sh.count, size: sh.size })
        }
        console.log(`写し ${list.length} 枚`)
      }

      /* ほかの 2 つの絵 */
      const others = await page.evaluate(() => CHK.others())
      add('着替え', L, 'ほかの絵（スマホ・PC の写し）も、止まらずに進む', others.length ? others.map((o) => (o.ok ? (o.glError ? `WebGL のエラー ${o.glError}` : '進む') : `止まる: ${o.error.split('\n')[0]}`)).join('、') : 'ほかの絵はない', '例外も WebGL のエラーもない', others.every((o) => o.ok && !o.glError))
    } catch (e) {
      add('着替え', L, '検査を最後まで流せる', `途中で止まった: ${String(e.message).split('\n').slice(0, 3).join(' / ')}`, '止まらない', false)
      console.error(e)
    }
  }
  await new Promise((r) => setTimeout(r, 300))
  add('画面', '', 'コンソールのエラー', errors.length ? `${errors.length} 件: ${errors.slice(0, 5).join(' / ')}` : '0 件', '0 件（エラー・例外・読み込みの失敗）', errors.length === 0)
  info.errors = errors
} catch (e) { failed = e; console.error(e) } finally { await browser.close() }

/* ---- ほかの検査（parts.py・natupy.mjs）の結果を足す ---- */
const extra = []
for (const f of WITH) {
  try { const j = JSON.parse(await readFile(f, 'utf8')); extra.push(j); for (const c of j.checks ?? []) checks.push({ source: j.name ?? f, look: '', note: '', ...c }) }
  catch (e) { checks.push({ source: f, group: 'ほかの検査', look: '', title: `${f} を読める`, value: `読めない: ${e.message}`, criterion: '読める', ok: false, note: '' }) }
}

/* ---- 報告を書く ---- */
const bad = checks.filter((c) => c.ok === false), good = checks.filter((c) => c.ok === true), none = checks.filter((c) => c.ok == null)
const verdict = bad.length || failed ? '不合格' : '合格'
const report = { name: NAME, url: URL_, out: OUT, when: new Date().toISOString(), verdict, counts: { pass: good.length, fail: bad.length, info: none.length }, step: '1/60 秒', expect: E, ...info, checks, shots, sheets, extra: extra.map((j) => ({ name: j.name, tables: j.tables ?? [] })) }
await writeFile(join(OUT, 'report.json'), JSON.stringify(report, null, 1))
const cell = (s) => String(s ?? '').replace(/\|/g, '｜').replace(/\n/g, ' '), mark = (ok) => (ok === true ? '合格' : ok === false ? '**不合格**' : '—')
const table = (rows) => ['| 区分 | 姿 | 項目 | 値 | 基準 | 判定 |', '|---|---|---|---|---|---|', ...rows.map((c) => `| ${cell(c.group)} | ${cell(c.look)} | ${cell(c.title)} | ${cell(c.value)}${c.note ? `<br>（${cell(c.note)}）` : ''} | ${cell(c.criterion)} | ${mark(c.ok)} |`)].join('\n')
const md = [`# 全身で動く案内役の検査（${NAME}）`, '',
  `- 結果: **${verdict}**（合格 ${good.length}・不合格 ${bad.length}・判定なし ${none.length}）`, `- 見本: ${URL_}`, `- 日時: ${new Date().toLocaleString('ja-JP')}`, `- 姿: ${info.looks.map((l) => `${l.name}（${l.key ?? '-'}）`).join('、') || '—'}`,
  `- 時間の進め方: 検査の側から 1/60 秒ずつ（乱数は決まった並び。何度流しても同じ値になる）`, `- 出力先: ${OUT}`, ...(failed ? ['', `**検査が途中で止まった**: ${String(failed.message).split('\n')[0]}`] : []), '',
  '## 不合格の項目', '', bad.length ? table(bad) : 'なし', '',
  '## 画面を動かして、数値で判定した項目（run.mjs）', '', table(checks.filter((c) => c.source === 'browser')), '',
  ...extra.flatMap((j) => [`## ${j.title ?? j.name}`, '', table(checks.filter((c) => c.source === j.name)), '', ...(j.tables ?? []).flatMap((t) => [`### ${t.title}`, '', `| ${t.head.map(cell).join(' | ')} |`, `|${t.head.map(() => '---').join('|')}|`, ...t.rows.map((r) => `| ${r.map(cell).join(' | ')} |`), ''])]),
  '## 目で見る用の写し（判定していない）', '', shots.length ? '一覧の絵（コマごとに名前の札つき）:' : '写しは撮っていない（--no-shots）。', '', ...sheets.map((s) => `- ${s.lookName}・${s.title}（${s.count} コマ）: \`${join(OUT, s.file)}\``), '',
  ...(shots.length ? ['1 枚ずつの写し（876×1170 ほど）:', '', '| 姿 | 組 | 名前 | ファイル |', '|---|---|---|---|', ...shots.map((s) => `| ${cell(s.lookName)} | ${s.group} | ${cell(s.label)} | \`${s.file}\` |`), ''] : []),
  '目で見る項目の一覧は `tools/check/README.md` の「目で見る項目」。', ''].join('\n')
await writeFile(join(OUT, 'report.md'), md)

console.log(`\n${bad.length ? '不合格の項目:\n' + bad.map((c) => `  - [${c.look || c.group}] ${c.title}: ${c.value}（基準: ${c.criterion}）`).join('\n') + '\n' : ''}結果: ${verdict}（合格 ${good.length}・不合格 ${bad.length}・判定なし ${none.length}）\n報告: ${join(OUT, 'report.md')}`)
process.exit(bad.length || failed ? 1 : 0)
