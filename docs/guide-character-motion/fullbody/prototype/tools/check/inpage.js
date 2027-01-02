/* 見本の画面の中で動かす、検査の道具。run.mjs が、見本を開いたあとに読み込む（見本のファイルは書き換えない）。
   画面の側の名前（main・all・AVATAR・IMAGES・LOOK・TUNE・GESTURES・dress・apply・rewear）は、rig/rig.js と rig/page.html のもの。
   時間は、ここから main.tick(1/60) を呼んで進める（run.mjs が、画面の側の自動の進行を止めてある）。だから、何度流しても同じ結果になる */
(() => {
  const DT = 1 / 60, RAD = Math.PI / 180, $ = (s) => document.querySelector(s), noop = () => {}
  const C = (window.CHK = { DT, thumbs: [], list: [] })
  const aspect = () => main.canvas.width / main.canvas.height || 0.75
  const pressed = (sel) => $(sel)?.getAttribute('aria-pressed') === 'true'

  /** sec 秒だけ進める。絵を描くのは最後のコマだけ（途中のコマは、計算だけして速く進める）。each は、コマごとに呼ぶ */
  C.step = (sec, each) => {
    const n = Math.max(1, Math.round(sec / DT))
    for (let i = 0; i < n; i++) {
      if (i < n - 1) main.draw = noop
      try { main.tick(DT) } finally { delete main.draw }
      each?.(i, n)
    }
  }
  /** 身ぶり・表情・ばねを、立ち姿に戻してから、少し進める（写しを撮る前にだけ使う。数値の検査では使わない） */
  C.reset = (settle = 0.5) => {
    main.setStill(true); main.still = false
    main.setMood(null); main.setFeeling(null); main.look(null); main.point(null)
    Object.assign(main.feel, { x: 0, y: 0, vx: 0, vy: 0, goal: null, apex: 0 }); main.moodLv = { angry: 0, sad: 0, fun: 0 }; main.smile = 0
    main.hop = 0; main.hopV = 0; main.avert = 0; main.blinkT = -1; main.blinkIn = 99   // 写しの途中で、まばたきが入らないようにする
    main.glance = { x: 0, y: 0, left: 99 }; Object.assign(main.eye, { x: 0, y: 0, t: -1 }); main.head = [0, 0]   // 目をときどき動かす分も止める（大きく動かすと、まばたきをはさむため）
    C.step(settle)
  }
  /** 画角を替える（次のコマで、すぐ切り替わる）。rect を渡すと、その範囲を、名前を付けて足す */
  C.view = (name, rect) => { if (rect) main.av.views[name] = rect; main.setView(name, true) }
  /** 絵の上の点 (cx, cy) を中心に、幅 w（絵の px）を映す */
  C.zoom = (name, cx, cy, w) => C.view(name, [cx - w / 2, cy - w / aspect() / 2, w, w / aspect(), 'top'])
  C.bone = (id) => main.bones.find((b) => b.id === id)
  /** 骨の点（pivot。無ければ a）が、いまの姿で、絵のどこにあるか */
  C.at = (id, key = 'pivot') => { const b = C.bone(id); return b ? apply(main.M[b.i], b[key] ?? b.a) : null }

  /* ---- 姿（衣装）---- */
  /** 姿の一覧。画面の数値（AVATAR.looks）から読む。無ければ、衣装の枠（wardrobe.outfit）の鍵。着せ替えが無ければ、いまの姿だけ */
  C.looks = () => {
    if (AVATAR.looks) return Object.entries(AVATAR.looks).map(([key, o]) => ({ key, name: o.name ?? key, note: o.note ?? '' }))
    if (AVATAR.wardrobe?.outfit) return Object.entries(AVATAR.wardrobe.outfit).map(([key, o]) => ({ key, name: o.label ?? key, note: o.note ?? '' }))
    return [{ key: null, name: AVATAR.name ?? 'そのまま', note: '着せ替えなし' }]
  }
  /** 姿を替える。画面の呼び名のボタンを押す（無ければ、LOOK を書き換えて rewear()）。着替えは非同期なので、終わるまで待つ */
  C.wear = async (key) => {
    let how = 'なし'
    if (key != null) {
      const b = [...document.querySelectorAll('#looks button')].find((x) => x.dataset.name === key)
      if (b) { b.click(); how = 'ボタン' } else { for (const s of Object.keys(LOOK)) if (AVATAR.wardrobe[s]?.[key]) LOOK[s] = key; rewear(); how = 'rewear()' }
    }
    const done = async () => { await Promise.all(all.map((a) => a.ready)); await new Promise((r) => setTimeout(r, 0)) }
    await Promise.race([done().then(done), new Promise((_, no) => setTimeout(() => no(new Error('着替えが 60 秒たっても終わらない')), 60000))])
    const m = main.mesh, av = main.av, want = (AVATAR.wardrobe ? dress(AVATAR, LOOK) : AVATAR).parts ?? [], ids = (a) => (a.av.parts ?? []).map((p) => p.id).join(',')
    const count = new Array(av.parts?.length ?? 1).fill(0); if (m) for (let v = 0; v < m.N; v++) count[m.layer[v]]++
    main.tick(0)
    const gl = main.gl
    return {
      how, look: { ...LOOK }, pressed: [...document.querySelectorAll('#looks button')].filter((x) => x.getAttribute('aria-pressed') === 'true').map((x) => x.dataset.name),
      slots: key == null || !AVATAR.wardrobe ? [] : Object.keys(LOOK).filter((s) => AVATAR.wardrobe[s]?.[key]).map((s) => [s, LOOK[s]]),
      parts: (av.parts ?? []).map((p, i) => ({ id: p.id, img: p.img, image: !!IMAGES[p.img], vertices: count[i], follow: p.follow ?? null, joint: p.joint ?? null })),
      wantParts: want.map((p) => p.id).join(','), gotParts: all.map(ids), meshes: all.map((a) => !!a.mesh),
      N: m?.N ?? 0, triangles: m ? m.tri.length / 3 : 0, bones: av.bones.length, soft: av.soft?.length ?? 0, tex: main.tex ? [main.tex.width, main.tex.height] : null,
      gl: !!gl, glLost: gl ? gl.isContextLost() : null, glError: gl ? gl.getError() : null, maxTexture: gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : null,
      sway: av.sway ? { data: av.sway.data, cond: av.sway.data.replace(/^.*_/, ''), softness: av.sway.softness, damping: av.sway.damping, on: main.swayOn, points: (m?.sway ?? []).map((s) => s.ids.length) } : null,
      tune: { ...TUNE }, standard: AVATAR.sway ? { volume: AVATAR.sway.volume ?? AVATAR.sway.data.replace(/_[a-z]+$/, ''), softness: AVATAR.sway.softness ?? 1, damping: AVATAR.sway.damping ?? 1 } : null,
      canvas: [main.canvas.width, main.canvas.height], views: Object.keys(av.views)
    }
  }
  /** ほかの 2 つの絵（「画面での出し方」のスマホと PC）も、何コマか進めて、止まらないことを確かめる */
  C.others = (frames = 20) => all.slice(1).map((a, i) => { try { for (let n = frames; n--;) a.tick(DT); return { i, ok: true, glError: a.gl ? a.gl.getError() : null } } catch (e) { return { i, ok: false, error: String(e?.stack ?? e) } } })

  /* ---- 立ち姿が、画面から切れていないか ---- */
  /** 直前に描いたコマの、端の 1 列（上下左右）にある、不透明な画素の数と、絵のある範囲。同じ処理の中で、描いた直後に呼ぶ */
  C.edges = (alpha = 8) => {
    const w = main.canvas.width, h = main.canvas.height, c = document.createElement('canvas'); c.width = w; c.height = h
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(main.canvas, 0, 0)
    const d = g.getImageData(0, 0, w, h).data, on = (x, y) => d[(y * w + x) * 4 + 3] > alpha
    let top = 0, bottom = 0, left = 0, right = 0, x0 = w, y0 = h, x1 = -1, y1 = -1, any = 0
    for (let x = 0; x < w; x++) { if (on(x, 0)) top++; if (on(x, h - 1)) bottom++ }
    for (let y = 0; y < h; y++) { if (on(0, y)) left++; if (on(w - 1, y)) right++ }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) { any++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    return { size: [w, h], edge: { top, bottom, left, right }, pixels: any, box: any ? [x0, y0, x1, y1] : null, margin: any ? { top: y0, bottom: h - 1 - y1, left: x0, right: w - 1 - x1 } : null, scale: w / main.view[2] }
  }
  C.stillEdges = (view = 'full', alpha = 8) => { main.setStill(true); C.view(view); main.tick(0); const e = C.edges(alpha); main.still = false; return e }
  /** 網の頂点が、いまの画角から、どれだけ外へ出ているか（絵の px。透明なふちのマスも含むので、数 px 大きめに出る） */
  const outside = () => {
    const o = main.out, v = main.view, r = { top: 0, bottom: 0, left: 0, right: 0 }
    for (let i = 0; i < o.length; i += 2) { const x = o[i], y = o[i + 1]; if (x > 1e6) continue; r.left = Math.max(r.left, v[0] - x); r.right = Math.max(r.right, x - v[0] - v[2]); r.top = Math.max(r.top, v[1] - y); r.bottom = Math.max(r.bottom, y - v[1] - v[3]) }
    return r
  }

  /* ---- 胸の揺れ（NatuPy）---- */
  /** 身ぶりの間の、胸の表面のずれの最大（mm）。コマごとに main.swayPeak を 0 に戻してから進め、そのコマの値を読む（swayPeak は m） */
  C.sway = (gesture, { settle = 2, tail = 0.8 } = {}) => {
    if (!GESTURES[gesture]) return { gesture, missing: true }
    main.setStill(false); if (main.av.views.full) C.view('full')
    const run = (sec, fn) => { for (let i = 0, n = Math.round(sec / DT); i < n; i++) { main.swayPeak = 0; main.draw = noop; try { main.tick(DT) } finally { delete main.draw } fn(main.swayPeak * 1000, (i + 1) * DT) } }
    let before = 0, max = 0, at = 0, min = Infinity, frames = 0; const out = { top: 0, bottom: 0, left: 0, right: 0 }
    run(settle, (p, t) => { if (t > settle - 0.5) before = Math.max(before, p) })
    const dur = GESTURES[gesture].at(-1)[0]; main.act(gesture)
    run(dur + tail, (p, t) => { frames++; min = Math.min(min, p); if (p > max) { max = p; at = t } const o = outside(); for (const k in out) out[k] = Math.max(out[k], o[k]) })
    return { gesture, seconds: dur, frames, maxMm: max, atSec: at, minMm: min, beforeMm: before, data: main.av.sway?.data ?? null, on: main.swayOn, outOfView: out }
  }
  /** 「胸の揺れ」のボタンで、入り切りする。押したあとの状態を返す */
  C.swayButton = (want) => { const b = $('#sway'); if (b && !b.hidden && pressed('#sway') !== want) b.click(); else if (!b || b.hidden) all.forEach((a) => a.setSway(want)); return { button: !!b && !b.hidden, pressed: pressed('#sway'), on: all.map((a) => a.swayOn) } }
  /** 体積の欄（#vol）を動かして、選べる体積の一覧を読む。読んだあとは「体積を標準に戻す」を押す */
  C.volumes = () => {
    const el = $('#vol'); if (!el || el.parentElement.hidden || +el.max < 1) return null
    const list = []; for (let i = 0; i <= +el.max; i++) { el.value = i; el.dispatchEvent(new Event('input')); list.push(String(TUNE.volume)) }
    return { list, ...C.volumeBase() }
  }
  C.setVolume = (i) => { const el = $('#vol'); el.value = i; el.dispatchEvent(new Event('input')); return { volume: String(TUNE.volume), data: main.av.sway.data, drawn: main.av.sway.drawn ?? null, text: el.parentElement.querySelector('output').textContent } }
  C.volumeBase = () => { const el = $('#vol'); $('#volbase').click(); return { base: String(TUNE.volume), baseIdx: +el.value, data: main.av.sway.data, text: el.parentElement.querySelector('output').textContent } }

  /* ---- 付いて動くパーツ（follow）と、つなぎ目（joint）---- */
  /** 付く物の頂点と、付く先の網の「同じ場所」の頂点を組にして、重みの差と、動かしたときの位置の差（絵の px）の最大を測る。
      rigid: 骨と顔の向きによる変形だけ（胸の揺れを切り、揺れる所のばねを、コマごとに止める）。どの組も 0 になるはず
      natural: そのままの動き。付く物だけが自分の揺れを持つ組（スカート・胸）は、ずれるのが正しいので、分けて数える */
  C.follow = (gestures = ['shake', 'tilt', 'jump']) => {
    const m = main.mesh, P = main.av.parts ?? [], hostOf = (p) => p.follow ?? p.joint?.part
    const maps = P.map(() => new Map()), key = (v) => m.rest[v * 2] * 8192 + m.rest[v * 2 + 1]
    for (let v = 0; v < m.N; v++) maps[m.layer[v]].set(key(v), v)
    const fx = new Map(); m.soft.forEach((s, i) => { const L = s.list; for (let k = 0; k < L.length; k += 3) fx.set(L[k], (fx.get(L[k]) ?? '') + `${i}:${L[k + 1].toFixed(5)}:${L[k + 2].toFixed(5)};`) })
    const swayV = new Set(); for (const s of m.sway ?? []) for (const v of s.ids) swayV.add(v)
    const wmap = (v) => { const o = new Map(); for (let k = 0; k < 4; k++) { const w = m.Wt[v * 4 + k]; if (w > 0) o.set(m.I[v * 4 + k], (o.get(m.I[v * 4 + k]) ?? 0) + w) } return o }
    const items = []
    P.forEach((p, n) => {
      const h = hostOf(p); if (!h) return
      const hn = P.findIndex((o) => o.id === h && !hostOf(o)), it = { part: p.id, host: h, kind: p.joint ? 'joint' : 'follow', jointY: p.joint?.y ?? null, hostFound: hn >= 0, total: 0, scope: 0, pairs: [], weightDiff: 0 }
      for (const [k, v] of maps[n]) {
        it.total++; if (p.joint && m.rest[v * 2 + 1] > p.joint.y[0]) continue   // つなぎ目は、上の端（joint.y[0]）より上だけ
        it.scope++; const u = hn >= 0 ? maps[hn].get(k) : undefined; if (u == null) continue
        it.pairs.push([v, u, fx.get(v) === fx.get(u) && !swayV.has(v) && !swayV.has(u)])
        const a = wmap(v), b = wmap(u); for (const id of new Set([...a.keys(), ...b.keys()])) it.weightDiff = Math.max(it.weightDiff, Math.abs((a.get(id) ?? 0) - (b.get(id) ?? 0)))
      }
      items.push(it)
    })
    const o = main.out, swayWas = main.swayOn
    const pass = (rigid) => {
      const res = items.map(() => ({ same: 0, sameAt: null, other: 0 }))
      main.setStill(false); if (rigid) main.setSway(false)
      const tick = () => { if (rigid) for (const s of m.soft) s.ready = false; main.draw = noop; try { main.tick(DT) } finally { delete main.draw } }
      for (const g of gestures) {
        if (!GESTURES[g]) continue
        for (let n = 60; n--;) tick()
        main.act(g)
        for (let i = 0, n = Math.round((GESTURES[g].at(-1)[0] + 0.3) / DT); i < n; i++) {
          tick()
          items.forEach((it, k) => { for (const [v, u, same] of it.pairs) { if (o[v * 2] > 1e6 || o[u * 2] > 1e6) continue; const d = Math.hypot(o[v * 2] - o[u * 2], o[v * 2 + 1] - o[u * 2 + 1]); if (rigid || same) { if (d > res[k].same) { res[k].same = d; res[k].sameAt = `${g} ${((i + 1) * DT).toFixed(2)} 秒` } } else if (d > res[k].other) res[k].other = d } })
        }
      }
      for (let n = 90; n--;) tick()
      main.setSway(swayWas)
      return res
    }
    const rigid = pass(true), natural = pass(false)
    return { gestures: gestures.filter((g) => GESTURES[g]), items: items.map((it, k) => ({ part: it.part, host: it.host, kind: it.kind, jointY: it.jointY, hostFound: it.hostFound, total: it.total, scope: it.scope, pairs: it.pairs.length, outside: it.scope - it.pairs.length, sameFx: it.pairs.filter((q) => q[2]).length, weightDiff: it.weightDiff, rigidPx: rigid[k].same, rigidAt: rigid[k].sameAt, naturalPx: natural[k].same, naturalAt: natural[k].sameAt, ownSwingPx: natural[k].other })) }
  }

  /* ---- 目・まばたき・息・口・跳ね・笑顔（動きの付け方。姿によらない） ---- */
  /** 動きの付け方を、時間を進めて測る。利用者が挙げた投稿の 9 つの考え方（イトハ・京子さんと同じ）に、1 つずつ当たる数を返す */
  C.faceMotion = () => {
    const quiet = (fn) => { main.draw = noop; try { fn() } finally { delete main.draw } }, run = (sec, each) => { for (let i = 0, n = Math.round(sec / DT); i < n; i++) { quiet(() => main.tick(DT)); each?.((i + 1) * DT) } }
    const stat = (a) => { const m = a.reduce((s, x) => s + x, 0) / (a.length || 1); return { n: a.length, mean: m, sd: Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length || 1)) } }
    const out = {}
    if (main.av.views.full) C.view('full')

    // 1. まばたき: 間隔（始まりから次の始まりまで）と、閉じる・開くの時間
    C.reset(); main.blinkIn = 1; main.glance.left = 1
    { const starts = []; let was = -1, up = 0, down = 0, blinks = 0, prev = 0
      run(300, (t) => { const b = main.blinkT; if (b >= 0 && was < 0) { starts.push(t); blinks++ } was = b; const l = main.lid; if (l > prev + 1e-9) up += DT; else if (l < prev - 1e-9) down += DT; prev = l })
      const gaps = starts.slice(1).map((s, i) => s - starts[i]), long = gaps.filter((g) => g > 0.5), st = stat(gaps)
      out.blink = { seconds: 300, count: starts.length, mean: st.mean, cv: st.sd / (st.mean || 1), min: Math.min(...gaps), max: Math.max(...gaps), doubles: gaps.length - long.length, closeSec: up / (blinks || 1), openSec: down / (blinks || 1) } }

    // 2・3. 見る先: 目が先に跳び、頭は遅れて追う。向きは、見る先への角度と同じ
    { const r = main.canvas.getBoundingClientRect(), fc = main.av.face.center, V = main.view, cx = r.left + (fc[0] - V[0]) / V[2] * r.width, cy = r.top + (fc[1] - V[1]) / V[3] * r.height, R = r.width * 0.8
      C.reset(); const dx = R * 0.75, dy = -R * 0.4, far = Math.min(1, Math.hypot(dx, dy) / R), want = [dx / Math.hypot(dx, dy) * far, dy / Math.hypot(dx, dy) * far]
      main.look({ x: cx + dx, y: cy + dy })
      let eye90 = null, head63 = null, headMax = 0, blinked = false
      run(2.5, (t) => { if (eye90 == null && main.eye.x >= want[0] * 0.9) eye90 = t; if (head63 == null && main.head[0] >= want[0] * 0.8 * 0.632) head63 = t; headMax = Math.max(headMax, main.head[0]); if (t < 0.2 && main.blinkT >= 0) blinked = true })
      out.gaze = { eye90, head63, headOver: headMax / (want[0] * 0.8) - 1, blinked }
      let worst = 0; const list = []
      for (const deg of [20, 75, 140, -35, -110, -165]) {
        C.reset(); const a = deg * RAD, d = R * 0.6; main.look({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d }); run(0.5)
        const got = Math.atan2(main.eye.y, main.eye.x) / RAD, diff = Math.abs(((got - deg + 540) % 360) - 180); worst = Math.max(worst, diff); list.push([deg, got])
      }
      out.angle = { worstDeg: worst, list }; main.look(null) }

    // 4・5. 息と、立ち姿の揺れ
    C.reset(0.2)
    { const ups = [], head = []; let prev = main.p?.breath ?? 0, inh = 0, exh = 0
      run(60, (t) => { const b = main.p.breath; if (prev < 0 && b >= 0) ups.push(t); if (b > prev + 1e-9) inh += DT; else if (b < prev - 1e-9) exh += DT; prev = b; head.push(main.p.headR / RAD) })
      const per = stat(ups.slice(1).map((s, i) => s - ups[i])), lagN = Math.round(5 / DT), hs = stat(head)
      let num = 0; for (let i = lagN; i < head.length; i++) num += (head[i] - hs.mean) * (head[i - lagN] - hs.mean)
      out.breath = { cycles: per.n, mean: per.mean, sd: per.sd, inhale: inh / (per.n || 1), exhale: exh / (per.n || 1) }
      out.idle = { headRange: Math.max(...head) - Math.min(...head), repeat5s: num / ((head.length - lagN) * hs.sd * hs.sd || 1) } }

    // 6. 髪: つけ根（頭）より遅れて付いてくる。毛先はさらに遅れ、左右で少しずれる
    { const gesture = GESTURES.tilt ? 'tilt' : GESTURES.shake ? 'shake' : null, list = main.mesh.soft.filter((s) => s.chain && s.bone === 'head' && s.list.length)
      out.hair = { gesture, items: [] }
      if (gesture && list.length) {
        C.reset(1); const bi = (s) => main.bones.findIndex((b) => b.id === s.bone), rec = list.map((s) => ({ id: s.id, a0: apply(main.M[bi(s)], s.anchor)[0], a: [], s0: [], s1: [] }))
        main.act(gesture); run(GESTURES[gesture].at(-1)[0] + 1, () => list.forEach((s, k) => { const a = apply(main.M[bi(s)], s.anchor)[0]; rec[k].a.push(a - rec[k].a0); rec[k].s0.push(s.sx[0].x - rec[k].a0); rec[k].s1.push(s.sx[1].x - rec[k].a0) }))
        // 遅れ: つけ根の動きを τ 秒ずらしたとき、髪の動きとの相関がいちばん高くなる τ（コマの間は、放物線で補う）
        const lagOf = (a, s) => { const n = a.length, M = Math.round(0.6 / DT), c = []; for (let k = 0; k <= M; k++) { let ab = 0, aa = 0, bb = 0; for (let i = 0; i + k < n; i++) { ab += a[i] * s[i + k]; aa += a[i] * a[i]; bb += s[i + k] * s[i + k] } c.push(ab / Math.sqrt(aa * bb || 1)) }
          let k = c.indexOf(Math.max(...c)), d = 0; if (k > 0 && k < M) { const q = c[k - 1] - 2 * c[k] + c[k + 1]; if (q) d = (c[k - 1] - c[k + 1]) / (2 * q) } return { lag: (k + d) * DT, corr: c[k] } }
        for (const r of rec) { const peak = Math.max(...r.a.map(Math.abs)), m = lagOf(r.a, r.s0), e = lagOf(r.a, r.s1); out.hair.items.push({ id: r.id, movePx: peak, mid: m.lag, tip: e.lag, corr: Math.min(m.corr, e.corr), over: Math.max(...r.s1.map(Math.abs)) / (peak || 1) - 1 }) }
      } }

    // 7. 口: 速く開いて、ゆっくり閉じる（声の大きさは使わない。読みがなから決める）
    { C.reset(); const key = main.mouthP?.a ? 'a' : null, val = () => (key ? main.mw[key] ?? 0 : main.lip.h)
      const len = main.speak('あ'); let peak = 0, rise = null, endAt = null, fall = null; const tr = []
      run(len + 1.2, (t) => { const v = val(); tr.push(v); peak = Math.max(peak, v) })
      const speakEnd = Math.round(len / DT); tr.forEach((v, i) => { const t = (i + 1) * DT; if (rise == null && v >= peak * 0.9) rise = t; if (i >= speakEnd && fall == null && v <= peak * 0.1) fall = t - len })
      out.lip = { painted: !!key, speakSec: len, peak, rise, fall } }

    // 8. よろこぶ跳ね: 放物線（空中は、重力だけで動く）
    { const g = GESTURES.joy ? 'joy' : GESTURES.jump ? 'jump' : null; out.hop = { gesture: g, hops: [] }
      if (g) { C.reset(); main.act(g); let cur = null
        run(GESTURES[g].at(-1)[0] + 0.6, (t) => { const h = main.hop; if (h > 0) { (cur ??= { t0: t, y: [] }).y.push(h) } else if (cur) { out.hop.hops.push(cur); cur = null } })
        out.hop.hops = out.hop.hops.map((c) => { const y = c.y, d2 = []; for (let i = 2; i < y.length; i++) d2.push((y[i] - 2 * y[i - 1] + y[i - 2]) / (DT * DT)); const s = stat(d2); return { at: c.t0, air: y.length * DT, peakPx: Math.max(...y), gRatio: -s.mean / main.gravity, gSpread: s.sd / main.gravity } }) } }

    // 8-2. せりからの登場: しゃがんだまま台で床まで上がり、床を蹴って跳び、沈んで着地する。揺れは、身ぶりの「ジャンプ」と比べる。画面の端（立ち姿の左の端）より外へ、体を出さない
    if (main.enter) { const left = () => { let m = Infinity; for (let v = 0; v < main.out.length; v += 2) if (main.out[v] > -1e6 && main.out[v] < 1e6) m = Math.min(m, main.out[v]); return m }, U = main.U
      let jumpSway = 0; if (GESTURES.jump) { C.reset(1); main.act('jump'); run(1.5, () => { jumpSway = Math.max(jumpSway, main.swayPeak ?? 0) }) }
      C.reset(1); let rest = Infinity; run(12, () => { rest = Math.min(rest, left()) })   // 立っているだけでも体重移動で動くので、12 秒の間のいちばん左と比べる
      const ys = []; let onFloor = null, off = null, landed = null, crouch = 0, sink = 0, min = Infinity, sway = 0, end = null
      main.tick(DT); main.enter('full', { fresh: true }); const from = main.ride / U
      // 出る前の絵が残っていないか。描いた直後の同じ処理の中なので、画素を読める
      const gl = main.gl, px = new Uint8Array(main.canvas.width * main.canvas.height * 4); let stale = 0; if (gl) { gl.readPixels(0, 0, main.canvas.width, main.canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let k = 3; k < px.length; k += 4) if (px[k] > 8) stale++ }
      run(3, (t) => { const down = (main.p?.rootY ?? 0) / U
        if (main.hop > 0) { off ??= t; ys.push(main.hop) } else if (off != null) landed ??= t
        if (main.ride >= 0) onFloor ??= t
        if (off == null) crouch = Math.max(crouch, down); if (landed != null && t < landed + 0.4) sink = Math.max(sink, down)
        if (main.seri) min = Math.min(min, left()); else end ??= t; sway = Math.max(sway, main.swayPeak ?? 0) })
      const d2 = []; for (let i = 2; i < ys.length; i++) d2.push((ys[i] - 2 * ys[i - 1] + ys[i - 2]) / (DT * DT)); const s = stat(d2)
      out.seri = { from, stale: gl ? stale : null, peak: Math.max(0, ...ys) / U, onFloor, off, landed, end, crouch, sink, gRatio: -s.mean / main.gravity, gSpread: s.sd / main.gravity, outLeft: (rest - min) / U, swayMm: sway * 1000, jumpSwayMm: jumpSway * 1000, done: !main.seri && Math.abs(main.hop) < 1e-6 && Math.abs(main.ride) < 1e-6, view: main.viewName } }

    // 8-3. 身ぶりの途中で、次の身ぶりに替える。前の身ぶり（振る手・笑顔・傾き）が残らず、替えた瞬間に姿勢が飛ばない。待っている間の揺れも、途切れない
    { const K = Object.keys(main.goal), A = Object.keys(GESTURES), B = ['nod', 'showR', 'tilt', 'point', ...(main.enter ? ['enter'] : [])].filter((b) => b === 'point' || b === 'enter' || GESTURES[b])
      const r = main.canvas.getBoundingClientRect(), side = { x: r.left + r.width * 0.95, y: r.top + r.height * 0.4 }, home = main.viewName
      const go = (b) => { if (b === 'point') { main.point(null); main.point(side) } else if (b === 'enter') main.enter('bust'); else { main.point(null); main.act(b) } }
      const unit = (k) => ANGLES.includes(k) ? 1 / RAD : k === 'rootX' || k === 'rootY' ? 1 / main.U : 100
      main.skin = noop
      try {
        // ふつうに続けたときの、1 コマの動きの最大（値ごと）
        const top = Object.fromEntries(K.map((k) => [k, 1e-9])); let old = null
        const fast = (into) => () => { if (old) for (const k of K) into[k] = Math.max(into[k] ?? 0, Math.abs(main.p[k] - old[k])); old = { ...main.p } }
        for (const b of [...A, 'point']) { C.reset(); old = null; main.act('nod'); go(b); run(3, fast(top)) }
        const left = [], jumps = []; let cuts = 0
        for (const a of A) for (const at of [0.3, 0.9, 1.5]) for (const b of B) {
          if (a === b) continue
          C.reset(); main.act(a); run(at); old = { ...main.p }; cuts++
          const d = {}; go(b); run(0.3, fast(d)); if (b !== 'enter') for (const k of K) jumps.push({ a, b, at, k, ratio: d[k] / top[k] })
          run((GESTURES[b]?.at(-1)[0] ?? 1) + 0.3)
          if (b === 'point') { main.point(null); run(DT) }
          const rest = [...K.map((k) => [k, Math.abs(main.goal[k]) * unit(k)]), ...Object.keys(main.flag).map((k) => [k, Math.abs(main.flag[k]) * 100])].filter(([, v]) => v > 0.01)
          // 振れ: 替えて落ち着いたあとの 1 秒で、前腕がどれだけ行き来するか
          let lo = Infinity, hi = -Infinity; if (a === 'wave') { run(1); run(1, () => { lo = Math.min(lo, main.p.armRF / RAD); hi = Math.max(hi, main.p.armRF / RAD) }) }
          if (rest.length || hi - lo > 0) left.push({ a, b, at, keys: rest.map(([k]) => k), shake: a === 'wave' ? hi - lo : 0 })
          if (b === 'enter') { main.seri = null; main.ride = 0; C.view(home) }
        }
        jumps.sort((x, y) => y.ratio - x.ratio)
        out.carry = { cuts, left: left.filter((x) => x.keys.length), shake: Math.max(...left.map((x) => x.shake)), worst: jumps[0] }
      } finally { delete main.skin; C.view(home) } }

    // 9. 笑顔: すぐ出して、いちばん濃い所で止め、ゆっくり消す。不快から快へは、時間をかける。割合の合計は 1 を超えない
    { const total = () => main.smile + Object.values(main.moodLv).reduce((s, x) => s + x, 0); let sum = 0
      C.reset(); main.setMood('joy'); let on = null, lost = null, off = null
      run(0.25, (t) => { if (on == null && main.smile > 0.9) on = t; sum = Math.max(sum, total()) }); main.setMood(null)
      run(8, (t) => { const T = t + 0.25; if (on == null && main.smile > 0.9) on = T; if (on != null && lost == null && main.smile < 0.9) lost = T; if (lost != null && off == null && main.smile < 0.1) off = T; sum = Math.max(sum, total()) })
      C.reset(); main.setMood('angry'); run(2, () => { sum = Math.max(sum, total()) }); main.setMood('joy'); let cross = null
      run(4, (t) => { if (cross == null && main.smile > 0.9) cross = t; sum = Math.max(sum, total()) }); main.setMood(null)
      out.smile = { pressSec: 0.25, on, holdAfterRelease: lost == null ? null : lost - 0.25, fade: off == null || lost == null ? null : off - lost, fromAngry: cross, sumMax: sum } }

    C.reset(); return out
  }

  /* ---- 目で見る用の写し ---- */
  const TW = 384
  /** 直前に描いたコマを、舞台の背景の色の上に写す。同じ処理の中で、描いた直後に呼ぶ */
  C.shot = (meta) => {
    const src = main.canvas, c = document.createElement('canvas'); c.width = src.width; c.height = src.height
    const g = c.getContext('2d'); let bg = getComputedStyle(src.parentElement).backgroundColor; if (/, 0\)$|transparent/.test(bg)) bg = getComputedStyle(document.body).backgroundColor
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0)
    const t = document.createElement('canvas'); t.width = TW; t.height = Math.round(TW * c.height / c.width)
    const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(c, 0, 0, t.width, t.height)
    C.thumbs.push({ ...meta, canvas: t })
    return c.toDataURL('image/png')
  }
  const dark = (on) => { const b = $('#dark'); if (b && pressed('#dark') !== on) b.click() }
  /** 写しの一覧を作る。順に runScene(i) で撮る（前の場面の続きになっているものがあるので、順番は変えない） */
  C.prepare = () => {
    const f = main.av.face, [cx, cy] = f.center, [rx, ry] = f.radius, [W, H] = main.av.size, V = main.av.views, S = [], deg = (d) => d * RAD
    const add = (group, id, label, run, after) => S.push({ group, id, label, run, after })
    const arms = C.bone('armL.upper') && C.bone('armR.upper'), fore = C.bone('armL.fore') && C.bone('armR.fore')
    const sh = () => { const L = C.at('armL.upper'), R = C.at('armR.upper'); return { L, R, mid: [(L[0] + R[0]) / 2, (L[1] + R[1]) / 2], span: Math.abs(R[0] - L[0]) } }
    const still = (fn) => () => { main.setStill(true); fn(); main.tick(0) }
    const names = { full: '全身', half: '上半身', bust: 'バストアップ' }
    // 1. 立ち姿（動き なし）
    for (const v of ['full', 'half', 'bust']) if (V[v]) add('stand', `still-${v}`, `立ち姿・${names[v]}`, still(() => C.view(v)))
    if ($('#dark')) for (const v of ['full', 'bust']) if (V[v]) add('stand', `still-${v}-dark`, `立ち姿・${names[v]}（暗い背景）`, still(() => { dark(true); C.view(v) }), () => dark(false))
    // 2. 腕を上げる（両腕）。肩と腋
    if (arms) {
      for (const d of [40, 80, 115]) {
        add('arms', `arm${d}-shoulders`, `両腕を ${d} 度・両肩`, () => { C.reset(); main.goal.armLU = main.goal.armRU = deg(d); C.step(1.2); const s = sh(); C.zoom('chk_shoulders', s.mid[0], s.mid[1] + s.span * 0.25, s.span * 2.4); C.step(DT) })
        add('arms', `arm${d}-armpit`, `両腕を ${d} 度・腋と肩（画面の左）`, () => { const s = sh(); C.zoom('chk_armpit', s.L[0] - s.span * 0.1, s.L[1] + s.span * 0.12, s.span * 1.15); C.step(DT) })
      }
      add('arms', 'arm115-whole', '両腕を 115 度・全体', () => { C.view('chk_whole', [W * 0.1, 0, W * 0.8, H, 'top']); C.step(DT) })
      if (fore) add('arms', 'elbow85', 'ひじを 85 度曲げる（画面の左）', () => { C.reset(); main.goal.armLU = main.goal.armRU = deg(30); main.goal.armLF = main.goal.armRF = deg(85); C.step(1.2); const e = C.at('armL.fore', 'a'), s = sh(); C.zoom('chk_elbow', e[0], e[1], s.span * 1.0); C.step(DT) })
    }
    // 3. 身ぶりの途中
    const span = arms ? null : rx * 3
    if (GESTURES.wave) add('motion', 'wave', '手を振る途中（1.0 秒）', () => { C.reset(); const w = arms ? sh().span : span; C.zoom('chk_wave', cx + w * 0.55, cy + ry * 2.2, w * 2.8); main.act('wave'); C.step(1.0) })
    if (GESTURES.jump) {
      const k = GESTURES.jump.find((s) => 'jump' in s[1]), t0 = k?.[0] ?? 0.22, air = 2 * (k?.[1].jump ?? 0) * main.U / main.gravity, full = V.full ?? [W * 0.2, 0, W * 0.6, H, 'bottom']
      const times = [['ためる', Math.max(DT, t0 - 0.04)], ['踏み切り', t0 + 0.08], ['空中（頂点）', t0 + air / 2], ['着地', t0 + air + 0.08]]
      let now = 0
      times.forEach(([label, t], i) => add('motion', `jump-${i + 1}`, `ジャンプ ${i + 1}・${label}（${t.toFixed(2)} 秒）`, () => {
        if (!i) { C.reset(); C.view('chk_tall', [full[0], full[1] - H * 0.12, full[2], full[3] + H * 0.12, 'bottom']); main.act('jump'); now = 0 }
        C.step(t - now); now += Math.max(1, Math.round((t - now) / DT)) * DT
      }))
    }
    const head = () => C.zoom('chk_head', cx, cy + ry * 0.6, rx * 7)
    if (GESTURES.tilt) add('motion', 'tilt', '首をかしげる途中（0.8 秒）', () => { C.reset(); head(); main.act('tilt'); C.step(0.8) })
    if (GESTURES.shake) { add('motion', 'shake-1', '首を振る途中（0.3 秒）', () => { C.reset(); head(); main.act('shake'); C.step(0.3) }); add('motion', 'shake-2', '首を振る途中（0.7 秒・逆の向き）', () => C.step(0.4)) }
    // 4. 表情
    const face = V.bust ? () => C.view('bust') : () => C.zoom('chk_face', cx, cy, rx * 4.4)
    for (const [mood, label] of [['joy', '喜'], ['angry', '怒'], ['sad', '哀'], ['fun', '楽']]) add('face', `mood-${mood}`, `表情・${label}`, () => { C.reset(); face(); main.setMood(mood); C.step(1.6) }, () => main.setMood(null))
    add('face', 'blink', 'まばたき（閉じた所）', () => { C.reset(); face(); main.blinkT = 0; C.step(5 * DT) })
    // 5. 拡大（動き なし）
    if (arms) {
      add('zoom', 'zoom-shoulderL', '拡大・肩と腋（画面の左）', still(() => { const s = sh(); C.zoom('chk_z_shL', s.L[0], s.L[1] + s.span * 0.15, s.span * 1.1) }))
      add('zoom', 'zoom-shoulderR', '拡大・肩と腋（画面の右）', still(() => { const s = sh(); C.zoom('chk_z_shR', s.R[0], s.R[1] + s.span * 0.15, s.span * 1.1) }))
    }
    if (fore) add('zoom', 'zoom-elbow', '拡大・ひじ（立ち姿。画面の左）', still(() => { const e = C.at('armL.fore', 'a'); C.zoom('chk_z_elbow', e[0], e[1], rx * 2.8) }))
    add('zoom', 'zoom-headtop', '拡大・頭の縁', still(() => C.zoom('chk_z_head', cx, cy - ry, rx * 5)))
    add('zoom', 'zoom-hairrootL', '拡大・髪のつけ根（画面の左）', still(() => C.zoom('chk_z_hairL', cx - rx * 1.05, cy + ry * 1.1, rx * 2.8)))
    add('zoom', 'zoom-hairrootR', '拡大・髪のつけ根（画面の右）', still(() => C.zoom('chk_z_hairR', cx + rx * 1.05, cy + ry * 1.1, rx * 2.8)))
    if ($('#dark')) {
      add('zoom', 'zoom-headtop-dark', '拡大・頭の縁（暗い背景）', still(() => { dark(true); C.zoom('chk_z_head', cx, cy - ry, rx * 5) }), () => dark(false))
      if (arms) add('zoom', 'zoom-shoulderL-dark', '拡大・肩と腋（暗い背景）', still(() => { dark(true); const s = sh(); C.zoom('chk_z_shL', s.L[0], s.L[1] + s.span * 0.15, s.span * 1.1) }), () => dark(false))
    }
    C.list = S; C.thumbs = []
    return S.map(({ group, id, label }) => ({ group, id, label }))
  }
  C.runScene = (i) => {
    const s = C.list[i]
    try { s.run(); const state = { view: main.view.map((v) => Math.round(v)), smile: +main.smile.toFixed(3), mood: Object.fromEntries(Object.entries(main.moodLv).map(([k, v]) => [k, +v.toFixed(3)])), lid: +main.lid.toFixed(2), hop: Math.round(main.hop), still: main.still }
      return { group: s.group, id: s.id, label: s.label, state, url: C.shot({ group: s.group, id: s.id, label: s.label }) } } finally { s.after?.() }
  }
  /** 写しを終えたあと、立ち姿・全身・明るい背景に戻す */
  C.finish = () => { dark(false); C.reset(); if (main.av.views.full) C.view('full'); C.step(DT) }
  /** 一覧の絵（contact sheet）。コマごとに、名前の札を入れる */
  C.sheet = (group, title, cols = 4) => {
    const T = C.thumbs.filter((t) => t.group === group); if (!T.length) return null
    const tw = T[0].canvas.width, th = T[0].canvas.height, bar = 40, head = 60, gap = 10, n = Math.min(cols, T.length), rows = Math.ceil(T.length / n), font = '"Hiragino Sans", "Noto Sans JP", sans-serif'
    const c = document.createElement('canvas'); c.width = gap + n * (tw + gap); c.height = head + rows * (th + bar + gap)
    const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height)
    g.fillStyle = '#2b2530'; g.textBaseline = 'middle'; let size = 26; do { g.font = `bold ${size}px ${font}` } while (g.measureText(title).width > c.width - gap * 2 && --size > 12); g.fillText(title, gap, head / 2)
    T.forEach((t, i) => {
      const x = gap + (i % n) * (tw + gap), y = head + ((i / n) | 0) * (th + bar + gap)
      g.fillStyle = '#2b2530'; g.fillRect(x, y, tw, bar)
      g.fillStyle = '#ffffff'; let s = 19; do { g.font = `${s}px ${font}` } while (g.measureText(t.label).width > tw - 16 && --s > 10); g.fillText(t.label, x + 8, y + bar / 2 + 1)
      g.drawImage(t.canvas, x, y + bar); g.strokeStyle = '#2b2530'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, tw - 1, th + bar - 1)
    })
    return { url: c.toDataURL('image/png'), count: T.length, size: [c.width, c.height] }
  }
})()
