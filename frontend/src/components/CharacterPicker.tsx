import { availableCharacters, CPU_CHARACTER_IDS } from '../domain/cpu/character'
import type { CpuSettings } from '../domain/settings/types'
import { CPU_CHARACTERS, profileText } from '../presentation/cpuCharacters'
import { Button } from './Button'
import { CpuAvatar } from './CpuAvatar'
import { Dialog } from './Dialog'
import './CharacterPicker.css'

export interface CharacterPickerProps {
  selected: CpuSettings['character']
  /** 選べる人物。駒落ちでは、得意の戦法や好きな手を指せない人物を選べない */
  available: ReturnType<typeof availableCharacters>
  onSelect: (character: CpuSettings['character']) => void
  onBack: () => void
}

/** 「段階 8・角交換四間飛車」。入りきらないときは、段階と戦法の間で折り返す */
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
export function CharacterPicker({ selected, available, onSelect, onBack }: CharacterPickerProps) {
  const isLimited = available.length < CPU_CHARACTER_IDS.length
  return (
    <Dialog
      open
      title="相手を選ぶ"
      className="game-start-dialog character-picker"
      message={
        isLimited
          ? 'この手合割で得意な指し方ができない相手は、選べません。'
          : '選ぶと、その人の段階になります。段階は後から変えられます。'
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
        {CPU_CHARACTER_IDS.map((id) => (
          <li key={id}>
            <button
              type="button"
              className="character-card"
              aria-pressed={selected === id}
              disabled={!available.includes(id)}
              onClick={() => onSelect(id)}
            >
              <CpuAvatar character={id} kind="full" />
              <strong>{CPU_CHARACTERS[id].name}</strong>
              <ProfileLine text={profileText(id)} />
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
