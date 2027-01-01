import type { CpuCharacter } from '../domain/cpu/character'
import { CPU_LEVELS } from '../domain/cpu/levels'
import type { Story } from '../domain/cpu/story'
import { characterText, storyText } from '../presentation/cpuCharacters'
import { placeImage, sceneImage } from '../presentation/sceneImages'

const TOP_LEVEL = Math.max(...CPU_LEVELS)

/**
 * 舞台の絵（デザイン 20l・20m・M7i）。絵のないストーリーでは出さない。
 * レベル 20 の人は、開いてから壁の前に立つ
 */
export function StoryPlace({ story, open }: { story: Story; open: readonly CpuCharacter[] }) {
  const image = placeImage(story.id)
  if (!image) return null
  const host = open.find(({ level }) => level === TOP_LEVEL)
  const place = `${storyText(story.id).name}の道場。壁に名札が並`
  return (
    <div
      className="guide__place"
      role="img"
      aria-label={
        host ? `${place}び、その前に${characterText(host).name}が立っている` : `${place}んでいる`
      }
    >
      <img src={image} alt="" width={1536} height={1024} loading="lazy" />
      {host && (
        <img
          className="guide__place-host"
          src={sceneImage(host, 'body-front')}
          alt=""
          loading="lazy"
        />
      )}
    </div>
  )
}
