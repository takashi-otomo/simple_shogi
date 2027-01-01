/** 人物の演出で大きく見せる絵（800px、背景は透明）。URL だけを持ち、出すときに読み込む */
import type { CpuCharacter, StoryId } from '../domain/cpu/character'
import { EYES } from './sceneEyes'

type Turn = 'front' | 'side' | 'back'
/** body- は全身 */
export type SceneView = Turn | `body-${Turn}`

const IMAGES: Readonly<Record<string, string | undefined>> = import.meta.glob<string>(
  '../assets/scenes/*/*.webp',
  { eager: true, query: '?url', import: 'default' }
)

export const sceneImage = ({ story, id }: CpuCharacter, view: SceneView): string | undefined =>
  IMAGES[`../assets/scenes/${story}/${id}-${view}.webp`]

/** 「遊び方」の「人物」で見せる、舞台の絵（3:2）。ないストーリーもある */
export const placeImage = (story: StoryId): string | undefined =>
  IMAGES[`../assets/scenes/${story}/dojo.webp`]

/** 対局中のカットインの絵。「怒」の絵がない人物（写真）は、正面の絵を使う */
export const cueImage = (character: CpuCharacter): string | undefined =>
  IMAGES[`../assets/scenes/${character.story}/${character.id}-anger.webp`] ??
  sceneImage(character, 'front')

/** cueImage の、両目の中心の位置（0〜1） */
export const eyesOf = ({ story, id }: CpuCharacter): readonly [number, number] =>
  EYES[story]?.[id] ?? [0.5, 0.4]

/** 演出に使う絵があるか。なければ演出を出さない */
export const hasScene = (character: CpuCharacter): boolean => !!sceneImage(character, 'front')
/** 全身の絵があるか。文化祭は、三面図のある人物だけ */
export const hasBody = (character: CpuCharacter): boolean => !!sceneImage(character, 'body-back')
/** 横顔と後ろ姿もあるか */
export const hasViews = (character: CpuCharacter): boolean =>
  !!sceneImage(character, 'side') && !!sceneImage(character, 'back')
