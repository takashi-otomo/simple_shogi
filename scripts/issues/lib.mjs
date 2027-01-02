// Issue の本文が、docs/issues.md の型に合っているかを調べる
const KINDS = ['作業', '確認', '検討', '台帳']
const STATE = /^(未着手|進行中|(待ち|先送り)（.+）)$/
const FIELDS = ['種類', '状態', '次の一手', '最終確認']
const STALE_DAYS = { 先送り: 60 }
const DEFAULT_STALE_DAYS = 14

/** 人物の設計の Issue。別の手順で進めるので調べない */
export const isCharacterIssue = (title) =>
  /^(アパートの)?ストーリー[:：]|どのストーリーにも属さない案内役|^文化祭の/.test(title)

const field = (body, name) => body.match(new RegExp(`^> \\*\\*${name}\\*\\*: *(.+?)\\s*$`, 'm'))?.[1] ?? null

/** コードの囲みの中は、見出しやチェックボックスとして数えない */
function sections(body) {
  const found = new Map([['', []]])
  let name = ''
  let fenced = false
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) fenced = !fenced
    const heading = fenced ? null : line.match(/^## +(.+?)\s*$/)
    if (heading) {
      name = heading[1]
      found.set(name, [])
    } else if (!fenced) found.get(name).push(line)
  }
  return found
}

const box = (line) => line.match(/^\s*[-*] \[([ xX])\] +(.*)$/)

/** ほかのリポジトリへのリンクと、owner/repo#1 の形の参照 */
export function foreignRefs(text, repo) {
  const owner = repo.split('/')[0]
  const all = text.matchAll(new RegExp(`\\b${owner}/([\\w.-]+)`, 'g'))
  return [...new Set([...all].map((m) => m[0].replace(/[.]+$/, '')))].filter((ref) => ref !== repo)
}

export function checkIssue({ body, comments = [] }, { repo, today, publicRepo = true }) {
  const problems = []
  const fields = Object.fromEntries(FIELDS.map((name) => [name, field(body, name)]))
  for (const name of FIELDS) if (!fields[name]) problems.push(`先頭に「${name}」がない`)
  const kind = fields.種類
  const state = fields.状態
  if (kind && !KINDS.includes(kind)) problems.push(`種類は ${KINDS.join('・')} のどれか: ${kind}`)
  if (state && !STATE.test(state)) problems.push(`状態の書き方が違う: ${state}`)

  const worker = field(body, '作業番号')
  if (worker && !/^(なし|[0-9a-f]{6})$/.test(worker)) problems.push(`作業番号は 6 桁の番号だけを書く: ${worker}`)
  else if (state === '進行中' && (!worker || worker === 'なし')) problems.push('進行中なのに「作業番号」がない')

  const parts = sections(body)
  const goal = kind === '台帳' ? '残っていること' : '完了の定義'
  for (const name of ['目的', goal, '利用者が決めること']) {
    if (!parts.has(name)) problems.push(`「## ${name}」がない`)
    else if (!parts.get(name).some((line) => line.trim())) problems.push(`「## ${name}」が空`)
  }

  let done = 0
  let total = 0
  for (const [name, lines] of parts) {
    for (const line of lines) {
      const hit = box(line)
      if (!hit) continue
      const text = hit[2]
      const short = text.slice(0, 40)
      if (name !== goal) {
        problems.push(`チェックボックスが「${goal}」の外にある: ${short}`)
        continue
      }
      total += 1
      if (hit[1] === ' ') {
        if (!/担当: *(Claude|利用者)/.test(text)) problems.push(`担当がない: ${short}`)
        if (!/確かめ方: *\S/.test(text)) problems.push(`確かめ方がない: ${short}`)
      } else {
        done += 1
        if (!/証拠: *\S/.test(text)) problems.push(`証拠がない: ${short}`)
      }
    }
  }
  if (parts.has(goal) && total === 0 && kind !== '台帳') problems.push(`「${goal}」にチェックボックスがない`)

  if (publicRepo) {
    for (const ref of foreignRefs([body, ...comments].join('\n'), repo)) {
      problems.push(`ほかのリポジトリを参照している: ${ref}`)
    }
  }

  const checked = Date.parse(fields.最終確認 ?? '')
  if (fields.最終確認 && Number.isNaN(checked)) problems.push(`最終確認は YYYY-MM-DD で書く: ${fields.最終確認}`)
  const limit = STALE_DAYS[state?.slice(0, 3)] ?? DEFAULT_STALE_DAYS
  const stale = (Date.parse(today) - checked) / 86_400_000 > limit

  return {
    problems,
    done,
    total,
    stale,
    closable: kind !== '台帳' && total > 0 && done === total,
    kind,
    state,
    next: fields.次の一手,
    worker
  }
}
