import type { View } from './views'

/** 身ぶりの名前（docs/guide-character-motion/fullbody の GESTURES） */
export type Gesture = 'wave' | 'showR' | 'nod' | 'joy' | 'tilt'

/** 全身を動かす仕組み（docs/guide-character-motion/fullbody/prototype/rig/rig.js） */
export interface Engine {
  av: { views: Record<string, View> }
  act(name: Gesture): void
  /** 手で指す先。null でやめる */
  point(target: Element | null): void
  look(target: Element | null): void
  speak(yomi: string): void
  hush(): void
  setView(name: 'bust' | 'stand', now?: boolean): void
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
