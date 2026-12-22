/** 秒 → m:ss（秒は切り捨て） */
export function formatTimestamp(seconds: number): string {
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** 1 → ①（20 まで） */
export function circledNumber(n: number): string {
  return String.fromCodePoint(0x2460 + n - 1)
}
