import type { CpuCharacter } from '../domain/cpu/character'
import type { CpuSettings } from '../domain/settings/types'
import { characterText, profileText } from '../presentation/cpuCharacters'
import { Button } from './Button'
import { CpuAvatar } from './CpuAvatar'
import { Dialog } from './Dialog'
import './CharacterPicker.css'

export interface CharacterPickerProps {
  selected: CpuSettings['character']
  /** ストーリーの全員 */
  members: readonly CpuCharacter[]
  /** 選べる人物。駒落ちでは、得意の戦法や好きな手を指せない人物を選べない */
  available: readonly CpuCharacter[]
  onSelect: (character: CpuSettings['character']) => void
  onBack: () => void
}

/** 「レベル 8・角交換四間飛車」。入りきらないときは、レベルと戦法の間で折り返す */
function ProfileLine({ text }: { text: string }) {
  const at = text.indexOf('・') + 1
  return (
    <span className="character-card__profile">
      {text.slice(0, at)}
      <wbr />
      {text.slice(at)}
    </span>
  )
}

/** 相手の人物の一覧。開始のダイアログと入れ替えて出す（デザイン 02f・M3b） */
export function CharacterPicker({
  selected,
  members,
  available,
  onSelect,
  onBack
}: CharacterPickerProps) {
  const isLimited = available.length < members.length
  return (
    <Dialog
      open
      title="相手を選ぶ"
      className="game-start-dialog character-picker"
      message={
        isLimited
          ? 'この手合割で得意な指し方ができない相手は、選べません。'
          : '選ぶと、その人のレベルになります。レベルは後から変えられます。'
      }
      onClose={onBack}
      actions={<Button onClick={onBack}>戻る</Button>}
    >
      <ul className="character-picker__list">
        <li>
          <button
            type="button"
            className="character-card"
            aria-pressed={selected === 'random'}
            onClick={() => onSelect('random')}
          >
            <span className="character-card__unknown" aria-hidden="true">
              ？
            </span>
            <strong>おまかせ</strong>
          </button>
        </li>
        {members.map((member) => (
          <li key={member.id}>
            <button
              type="button"
              className="character-card"
              aria-pressed={selected === member.id}
              disabled={!available.includes(member)}
              onClick={() => onSelect(member.id)}
            >
              <CpuAvatar character={member} kind="full" />
              <strong>{characterText(member).name}</strong>
              <ProfileLine text={profileText(member)} />
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
