/** 勝ちをサーバーで確かめ、署名の付いた勝ち進みをブラウザーに置く */
import { importPublicKey, openSigned } from '../../application/online/signedText'
import type { StoryProof, StoryTicket, StoryWinReport } from '../../application/online/storyProof'
import {
  StoryError,
  type ClaimResult,
  type StoryProblem,
  type StoryReferee
} from '../../application/ports/storyReferee'
import type { StoryId } from '../../domain/cpu/character'
import { STORY_IDS } from '../../domain/cpu/story'
import { CPU_VERSION } from '../../domain/cpu/version'
import type { StoryBadges, StoryWins } from '../../domain/record/storyProgress'
import type { StoryProgressRepository } from '../../domain/record/storyProgressRepository'

const PROOFS_KEY = 'shogi_story_proofs_v1'
const CLAIMS_KEY = 'shogi_story_claims_v1'
const API = '/api/story'
const TICKET_TIMEOUT_MS = 10_000
/** 強い相手の手は、計算し直すのに時間がかかる */
const CLAIM_TIMEOUT_MS = 60_000
/** 送れていない勝ちを残す数 */
const MAX_CLAIMS = 20

type Proofs = Partial<Record<StoryId, string>>

interface Claim {
  readonly story: StoryId
  readonly ticket: string
  readonly report: StoryWinReport
}

function read<T>(key: string, empty: T, isValid: (value: unknown) => boolean): T {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    return isValid(value) ? (value as T) : empty
  } catch {
    return empty
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    // 保存できなくても、いまの画面では進む
    console.error('ストーリーの進みを保存できませんでした', error)
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isClaims = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.every((each) => isRecord(each) && typeof each.ticket === 'string' && isRecord(each.report))

/** 返事の番号と中身。つながらないか、サーバーのない所なら null */
async function post(
  path: string,
  body: unknown,
  timeoutMs: number
): Promise<{ status: number; body: unknown } | null> {
  try {
    const response = await fetch(API + path, {
      method: 'POST',
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    })
    if (!response.headers.get('Content-Type')?.includes('json')) return null
    return { status: response.status, body: await response.json() }
  } catch {
    return null
  }
}

const PROBLEMS: Readonly<Record<number, StoryProblem>> = {
  409: 'outdated',
  429: 'tooFast',
  503: 'stopped'
}

/**
 * 保存してある勝ち進みの署名を確かめてから返す。画面を出す前に呼ぶ
 * @param publicKey サーバーの公開鍵。「x.y」の形
 */
export async function openStoryReferee(
  publicKey: string
): Promise<{ referee: StoryReferee; storyProgress: StoryProgressRepository }> {
  const key = await importPublicKey(publicKey)
  let proofs: Proofs = {}
  let wins: StoryWins = {}
  let badges: StoryBadges = {}

  /** 署名が正しいものだけを取り入れる */
  const accept = async (story: StoryId, text: unknown): Promise<boolean> => {
    if (typeof text !== 'string') return false
    const proof = await openSigned<StoryProof>('proof', text, key)
    if (proof?.story !== story) return false
    proofs = { ...proofs, [story]: text }
    wins = { ...wins, [story]: proof.beaten }
    badges = { ...badges, [story]: proof.badges ?? {} }
    return true
  }

  const saved = read<Record<string, unknown>>(PROOFS_KEY, {}, isRecord)
  for (const story of STORY_IDS) await accept(story, saved[story])

  const loadClaims = () => read<readonly Claim[]>(CLAIMS_KEY, [], isClaims)
  const dropClaim = (ticket: string) =>
    write(
      CLAIMS_KEY,
      loadClaims().filter((each) => each.ticket !== ticket)
    )

  const send = async ({ story, ticket, report }: Claim): Promise<ClaimResult> => {
    const body = { ticket, proof: proofs[story] ?? null, ...report }
    const answer = await post('/win', body, CLAIM_TIMEOUT_MS)
    if (answer?.status === 200) {
      const { proof } = answer.body as { proof?: unknown }
      if (!(await accept(story, proof))) return 'waiting'
      write(PROOFS_KEY, proofs)
      // 422 は確かめられなかった勝ち、400 は壊れた記録。どちらも、送り直しても変わらない
    } else if (answer?.status !== 422 && answer?.status !== 400) return 'waiting'
    dropClaim(ticket)
    return answer.status === 200 ? 'accepted' : 'rejected'
  }

  // 同じ勝ちを 2 度送らず、前の勝ちの証明を付けて次を送れるように、1 つずつ順に送る
  let queue: Promise<unknown> = Promise.resolve()
  const sendAll = (): Promise<ReadonlyMap<string, ClaimResult>> => {
    const run = queue.then(async () => {
      const results = new Map<string, ClaimResult>()
      for (const claim of loadClaims()) results.set(claim.ticket, await send(claim))
      return results
    })
    queue = run.catch(() => {})
    return run
  }

  return {
    storyProgress: {
      load: () => wins,
      // 勝ちは claim で加わる。ここでは、進行を消したときだけ、証明も消す
      save(next) {
        for (const story of STORY_IDS) {
          if (next[story]?.length !== 0 || !proofs[story]) continue
          proofs = { ...proofs, [story]: undefined }
          wins = { ...wins, [story]: [] }
          badges = { ...badges, [story]: {} }
          write(PROOFS_KEY, proofs)
          write(
            CLAIMS_KEY,
            loadClaims().filter((claim) => claim.story !== story)
          )
        }
      },
      loadBadges: () => badges,
      // バッジも claim で加わり、進行と一緒に消える
      saveBadges: () => {}
    },
    referee: {
      async begin(request) {
        const proof = proofs[request.story] ?? null
        const answer = await post(
          '/ticket',
          { ...request, cpu: CPU_VERSION, proof },
          TICKET_TIMEOUT_MS
        )
        if (answer?.status === 200) return answer.body as StoryTicket
        throw new StoryError((answer && PROBLEMS[answer.status]) ?? 'unreachable')
      },
      async claim(story, { ticket }, report) {
        write(CLAIMS_KEY, [...loadClaims(), { story, ticket, report }].slice(-MAX_CLAIMS))
        return (await sendAll()).get(ticket) ?? 'waiting'
      },
      watch(onChange) {
        const retry = () => {
          if (loadClaims().length === 0) return
          void sendAll().then((results) => {
            if ([...results.values()].includes('accepted')) onChange()
          })
        }
        retry()
        window.addEventListener('online', retry)
        return () => window.removeEventListener('online', retry)
      }
    }
  }
}
