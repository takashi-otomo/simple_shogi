const pad2 = (n: number): string => String(n).padStart(2, '0')

export function formatClock(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return h > 0 ? `${h}時間${m}分` : `${m}分${seconds % 60}秒`
}

export function formatMinutes(seconds: number): string {
  return `${Math.round(seconds / 60)}分`
}

export function formatRecordDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** 持ち時間の表示（0 → なし、300 → 5分、3600 → 1時間） */
export function formatMainTime(seconds: number): string {
  if (seconds <= 0) return 'なし'
  if (seconds % 3600 === 0) return `${seconds / 3600}時間`
  if (seconds % 60 === 0) return `${seconds / 60}分`
  return `${seconds}秒`
}

/** 秒読みの表示（0 → なし、30 → 30秒） */
export function formatByoyomi(seconds: number): string {
  return seconds <= 0 ? 'なし' : `${seconds}秒`
}
