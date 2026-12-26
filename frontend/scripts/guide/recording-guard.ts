/**
 * 録画の番人（#196）: 失敗が続いたときに録画を止め、アラートを出す。
 * 録画は 1 本に約 5 分かかる。原因を直さずにやり直しを繰り返したり、固まったまま待ち続けたりしないようにする
 */
import { readFileSync, writeFileSync } from 'node:fs'

export const RECORDING_LIMITS = {
  /** 続けてこの本数が失敗したら、残りを録画せずに中止する（環境の問題とみなす） */
  consecutive: 2,
  /** 同じ動画が、実行をまたいでこの回数失敗したら、人が解除するまで録画しない */
  perVideo: 3,
  /** 1 本の時間の上限（分）。超えたら固まったとみなして中止する */
  minutesPerVideo: 15
} as const

/** 同時に録画してよい本数。手元は PC の負荷と、こま落ちを避けるため 1 本ずつ */
export const maxConcurrency = (ci: boolean): number => (ci ? 2 : 1)

export interface RecordingGuardOptions {
  /** 動画ごとの失敗の回数を残すファイル（コミットしない） */
  historyPath: string
  /** いまの画面のコードの指紋 */
  screenHash: () => string
  limitMs?: number
}

export interface RecordingGuard {
  /**
   * 1 本を録画する。task には、画面のコードが変わっていないかを確かめる関数を渡す（出力を書く直前に呼ぶ）。
   * 失敗はそのまま投げ直す。中止したあとは task を始めずに失敗にする
   */
  run<T>(id: string, task: (checkScreen: () => void) => Promise<T>): Promise<T>
  /** 中止した理由。中止していなければ null */
  alert(): string | null
  /** 失敗の回数を消す（原因を直したあとに人が指定する） */
  reset(ids: readonly string[]): void
}

export function createRecordingGuard(options: RecordingGuardOptions): RecordingGuard {
  const { historyPath, screenHash, limitMs = RECORDING_LIMITS.minutesPerVideo * 60_000 } = options
  const startHash = screenHash()
  let consecutive = 0
  let halted: string | null = null

  const readHistory = (): Record<string, number> => {
    try {
      return JSON.parse(readFileSync(historyPath, 'utf8')) as Record<string, number>
    } catch {
      return {}
    }
  }
  const setCount = (id: string, count: number) => {
    const next = readHistory()
    if (count > 0) next[id] = count
    else delete next[id]
    writeFileSync(historyPath, `${JSON.stringify(next, null, 2)}\n`)
  }
  const halt = (reason: string): Error => {
    halted ??= reason
    return new Error(reason)
  }

  return {
    alert: () => halted,
    reset: (ids) => ids.forEach((id) => setCount(id, 0)),
    async run(id, task) {
      if (halted !== null) throw new Error('録画を中止したので、始めていません')
      if ((readHistory()[id] ?? 0) >= RECORDING_LIMITS.perVideo) {
        throw halt(
          `${id} は、これまでに ${RECORDING_LIMITS.perVideo} 回失敗しています。原因を直してから、--only ${id} --reset-failures で解除してください`
        )
      }
      let timer: NodeJS.Timeout | undefined
      const timeout = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(halt(`${id} が 1 本の時間の上限（${limitMs / 60_000} 分）を超えました`)),
          limitMs
        )
      })
      const checkScreen = () => {
        if (screenHash() !== startHash) {
          throw halt(
            `${id} の録画中に、画面のコードが変わりました。変更を終えてから録画してください`
          )
        }
      }
      try {
        const result = await Promise.race([task(checkScreen), timeout])
        consecutive = 0
        setCount(id, 0)
        return result
      } catch (error) {
        consecutive++
        setCount(id, (readHistory()[id] ?? 0) + 1)
        if (consecutive >= RECORDING_LIMITS.consecutive) {
          halt(`${consecutive} 本続けて失敗しました（最後は ${id}）`)
        }
        throw error
      } finally {
        clearTimeout(timer)
      }
    }
  }
}

/** 中止したときに出すアラート。GitHub Actions では、実行結果の画面の上に出る注釈も付ける */
export function formatAlert(reason: string, githubActions: boolean): string {
  const lines = [
    '',
    '🚨🚨🚨 アラート: 録画を中止しました 🚨🚨🚨',
    `理由: ${reason}`,
    '原因を調べて直すまで、同じ録画をやり直さないでください（docs/guide-playbook/05-video.md の「録画のルール」）。',
    ''
  ]
  if (githubActions) {
    lines.push(`::error title=録画を中止しました::${reason.replaceAll('\n', '%0A')}`)
  }
  return lines.join('\n')
}
