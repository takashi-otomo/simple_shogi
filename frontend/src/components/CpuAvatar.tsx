/** CPU の人物の絵。薄い緑の丸い地に載せる。飾りなので読み上げない（名前は文字で出す） */
import type { CpuCharacterId } from '../domain/cpu/character'
import './CpuAvatar.css'

/** scripts/design/avatars.ts で切り出した絵 */
const IMAGES = import.meta.glob<string>('../assets/characters/*.webp', {
  eager: true,
  query: '?url',
  import: 'default'
})

export interface CpuAvatarProps {
  character: CpuCharacterId
  /** full は胸まで。小さく出す所では、表情が読めるよう顔だけの face にする */
  kind?: 'full' | 'face'
}

export function CpuAvatar({ character, kind = 'face' }: CpuAvatarProps) {
  return (
    <img
      className="cpu-avatar"
      src={IMAGES[`../assets/characters/${character}-${kind}.webp`]}
      alt=""
      aria-hidden="true"
    />
  )
}
