import type { View } from './views'

/** 身ぶりの名前（docs/guide-character-motion/fullbody の GESTURES） */
export type Gesture = 'wave' | 'showR' | 'nod' | 'joy' | 'tilt'

export type ViewName = 'bust' | 'stand'

/** 全身を動かす仕組み（docs/guide-character-motion/fullbody/prototype/rig/rig.js） */
export interface Engine {
  av: { views: Record<string, View> }
  act(name: Gesture): void
  /** 手で指す先。null でやめる */
  point(target: Element | null): void
  look(target: Element | null): void
  speak(yomi: string, rate?: number): void
  hush(): void
  setView(name: ViewName, now?: boolean): void
  /** せりから出る。出終えたら（全身なら、着地して立ったら）解決する。fresh なら、先に沈まない */
  enter(name: ViewName, options: { fresh: boolean }): Promise<void>
  /** せりへ沈む */
  leave(): void
  /** 床の下で、画角が替わったとき */
  onView?: (name: ViewName) => void
  /** 1 コマごとの、床からの高さ（絵の px。床の下なら負） */
  onLift?: (lift: number) => void
  setStill(still: boolean): void
  destroy(): void
}

export interface EngineModule {
  preload(): Promise<unknown>
  /** 絵を読み終えたら返す */
  create(canvas: HTMLCanvasElement, views: Record<string, View>): Promise<Engine>
}

/**
 * 仕組みと絵の置き場所。権利の確認が済むまで、リポジトリにも公開するビルドにも入れず、
 * 手元の開発サーバーからだけ読む（作り方は docs/guide-character-motion/fullbody の「アプリで動かす」）
 */
const MODULE_URL = '/guide-fullbody.local/rig.mjs'

export const loadEngine = () => import(/* @vite-ignore */ MODULE_URL) as Promise<EngineModule>

export const preloadEngine = async () => (await loadEngine()).preload()
