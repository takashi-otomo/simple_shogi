import type { StoryId } from '../domain/cpu/character'
import type { Stories } from '../domain/cpu/cast'
import type { StoryWins } from '../domain/record/storyProgress'
import { storyProgressText, storyText } from '../presentation/cpuCharacters'
import { Button } from './Button'
import { CpuAvatar } from './CpuAvatar'
import { Dialog } from './Dialog'
import './StoryPicker.css'

export interface StoryPickerProps {
  ids: readonly StoryId[]
  stories: Stories
  selected: StoryId
  wins: StoryWins
  onSelect: (story: StoryId) => void
  onBack: () => void
}

/** ストーリーの一覧。押すと選んだことになる（デザイン 02m・M3f） */
export function StoryPicker({ ids, stories, selected, wins, onSelect, onBack }: StoryPickerProps) {
  return (
    <Dialog
      open
      title="ストーリーを選ぶ"
      className="game-start-dialog story-picker"
      message="選ぶと、相手が全員入れ替わります。記録と達成は、そのまま残ります。"
      onClose={onBack}
      actions={<Button onClick={onBack}>戻る</Button>}
    >
      <ul className="story-picker__list">
        {ids.map((id) => {
          const { faces, members } = stories[id]
          const { name, description } = storyText(id)
          return (
            <li key={id}>
              <button
                type="button"
                className="story-card"
                aria-pressed={id === selected}
                onClick={() => onSelect(id)}
              >
                <span className="story-card__faces">
                  {members
                    .filter((member) => faces.includes(member.id))
                    .map((member) => (
                      <CpuAvatar key={member.id} character={member} kind="full" />
                    ))}
                </span>
                <span className="story-card__text">
                  <strong>{name}</strong>
                  <span>{description}</span>
                  <small>{storyProgressText({ members }, wins[id] ?? [])}</small>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Dialog>
  )
}
