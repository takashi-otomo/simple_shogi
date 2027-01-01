import { Button } from '../components/Button'
import { CpuAvatar } from '../components/CpuAvatar'
import type { CpuCharacter } from '../domain/cpu/character'
import type { KeptKifu, Reading } from '../domain/record/beyond'
import { MORE_TO_HEAR } from '../presentation/beyondText'
import { characterText } from '../presentation/cpuCharacters'

/** 勝ち進みに合わせて増える、話・つながり・棋譜。まだ聞けない分は、中身も数も書かない */
export function Heard({
  character,
  reading,
  onPlay
}: {
  character: CpuCharacter
  /** まだ何も届いていなければ省く */
  reading?: Reading
  onPlay: (kifu: KeptKifu) => void
}) {
  const { stories = [], ties = [], kifu, hasMore = true } = reading ?? {}
  return (
    <div className="guide__heard">
      {stories.map(({ title, text }) => (
        <div key={title} className="guide__heard-story">
          <h5>{title}</h5>
          <p>{text}</p>
        </div>
      ))}
      {ties.length > 0 && (
        <div>
          <h5>つながり</h5>
          {ties.map((label) => (
            <p key={label} className="guide__tie">
              <span className="guide__tie-person">
                <CpuAvatar character={character} />
                <strong>{characterText(character).name}</strong>
              </span>
              <span className="guide__tie-line">{label}</span>
              <span className="guide__tie-unknown">？</span>
            </p>
          ))}
        </div>
      )}
      {kifu && (
        <div className="guide__kept-kifu">
          <div>
            <h5>{kifu.title}</h5>
            <p>{kifu.moves.length} 手</p>
          </div>
          <Button onClick={() => onPlay(kifu)}>棋譜を並べる</Button>
        </div>
      )}
      {hasMore && <p className="guide__more">{MORE_TO_HEAR}</p>}
    </div>
  )
}
