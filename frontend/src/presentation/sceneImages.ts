/** 人物の演出で大きく見せる絵（800px、背景は透明）。URL だけを持ち、出すときに読み込む */
import type { CpuCharacter } from '../domain/cpu/character'

export type SceneView = 'front' | 'side' | 'back'

const IMAGES: Readonly<Record<string, string | undefined>> = import.meta.glob<string>(
  '../assets/scenes/*/*.webp',
  { eager: true, query: '?url', import: 'default' }
)

export const sceneImage = ({ story, id }: CpuCharacter, view: SceneView): string | undefined =>
  IMAGES[`../assets/scenes/${story}/${id}-${view}.webp`]

/** 演出に使う絵があるか。なければ演出を出さない */
export const hasScene = (character: CpuCharacter): boolean => !!sceneImage(character, 'front')
/** 横顔と後ろ姿もあるか */
export const hasViews = (character: CpuCharacter): boolean =>
  !!sceneImage(character, 'side') && !!sceneImage(character, 'back')
