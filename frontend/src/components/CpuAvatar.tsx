/** CPU の人物の絵。丸い地の色はストーリーで決まる。飾りなので読み上げない（名前は文字で出す） */
import type { CpuCharacter } from '../domain/cpu/character'
import { characterText, storyText } from '../presentation/cpuCharacters'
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
}

export function CpuAvatar({ character, kind = 'face' }: CpuAvatarProps) {
  const { story, id } = character
  const style = { background: storyText(story).avatarBackground }
  const image = IMAGES[`../assets/characters/${story}/${id}-${kind}.webp`]
  if (!image) {
    // 絵ができるまでの仮の絵。ファイルを足すと、絵に替わる
    return (
      <span className="cpu-avatar cpu-avatar--initial" style={style} aria-hidden="true">
        <b>{[...characterText(character).name][0]}</b>
      </span>
    )
  }
  return <img className="cpu-avatar" style={style} src={image} alt="" aria-hidden="true" />
}
