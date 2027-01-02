/** CPU の人物の絵。丸い地の色はストーリーで決まる。飾りなので読み上げない（名前は文字で出す） */
import type { Mood } from '../application/battleMood'
import type { CpuCharacter } from '../domain/cpu/character'
import { characterText, storyText } from '../presentation/cpuCharacters'
import { PersonShadow } from './PersonShadow'
import './CpuAvatar.css'

/** scripts/design/avatars.ts で切り出した絵 */
const IMAGES: Readonly<Record<string, string | undefined>> = import.meta.glob<string>(
  '../assets/characters/*/*.webp',
  { eager: true, query: '?url', import: 'default' }
)

export interface CpuAvatarProps {
  character: CpuCharacter
  /** full は胸まで。小さく出す所では、表情が読めるよう顔だけの face にする */
  kind?: 'full' | 'face'
  /** 表情。その表情の絵がない人物（写真）は、いつもの顔のまま */
  mood?: Mood
}

export function CpuAvatar({ character, kind = 'face', mood = 'neutral' }: CpuAvatarProps) {
  const { story, id, guest } = character
  const style = { background: storyText(story).avatarBackground }
  const find = (name: string) =>
    guest ? guest.images[name] : IMAGES[`../assets/characters/${story}/${id}-${name}.webp`]
  const image = (mood !== 'neutral' && find(mood)) || find(kind)
  if (!image && guest) {
    return (
      <span className="cpu-avatar cpu-avatar--initial" style={style} aria-hidden="true">
        <PersonShadow />
      </span>
    )
  }
  if (!image) {
    // 絵ができるまでの仮の絵。ファイルを足すと、絵に替わる
    return (
      <span className="cpu-avatar cpu-avatar--initial" style={style} aria-hidden="true">
        <b>{[...characterText(character).name][0]}</b>
      </span>
    )
  }
  // 表情が変わるたびに作り直して、小さく跳ねる動きを 1 回だけ見せる
  return (
    <img
      key={image}
      data-mood={mood}
      className="cpu-avatar"
      style={style}
      src={image}
      alt=""
      aria-hidden="true"
    />
  )
}
