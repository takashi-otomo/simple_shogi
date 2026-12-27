/** CPU の人物の絵。丸い地の色はストーリーで決まる。飾りなので読み上げない（名前は文字で出す） */
import type { CpuCharacter } from '../domain/cpu/character'
import { avatarBackgroundOf } from '../presentation/cpuCharacters'
import './CpuAvatar.css'

/** scripts/design/avatars.ts で切り出した絵 */
const IMAGES = import.meta.glob<string>('../assets/characters/*/*.webp', {
  eager: true,
  query: '?url',
  import: 'default'
})

export interface CpuAvatarProps {
  character: CpuCharacter
  /** full は胸まで。小さく出す所では、表情が読めるよう顔だけの face にする */
  kind?: 'full' | 'face'
}

export function CpuAvatar({ character: { story, id }, kind = 'face' }: CpuAvatarProps) {
  return (
    <img
      className="cpu-avatar"
      style={{ background: avatarBackgroundOf(story) }}
      src={IMAGES[`../assets/characters/${story}/${id}-${kind}.webp`]}
      alt=""
      aria-hidden="true"
    />
  )
}
