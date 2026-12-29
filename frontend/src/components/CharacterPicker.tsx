import { useState } from 'react'
import type { CpuCharacter } from '../domain/cpu/character'
import type { Story } from '../domain/cpu/story'
import { nextMember, openMembers } from '../domain/record/storyProgress'
import type { CpuSettings } from '../domain/settings/types'
import { characterText, profileText, storyText } from '../presentation/cpuCharacters'
import { Button } from './Button'
import { ConfirmDialog } from './ConfirmDialog'
import { CpuAvatar } from './CpuAvatar'
import { Dialog } from './Dialog'
import { LockIcon } from './LockIcon'
import './CharacterPicker.css'

export interface CharacterPickerProps {
  selected: CpuSettings['character']
  story: Story
  /** ストーリーが 2 つ以上あるときに、説明の先頭に出す名前 */
  storyName?: string
  /** 勝った人物の id */
  beaten: readonly string[]
  /** 勝った人物だけを並べる（対 CPU 戦）。進行のリセットは出さない */
  onlyBeaten?: boolean
  onSelect: (character: CpuSettings['character']) => void
  /** このストーリーの進行を消す。確認は、この画面で済ませてから呼ぶ */
  onReset: () => void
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

/** 相手の人物の一覧。弱い順に並べ、開いていない相手は伏せる（デザイン 02k・M3d） */
export function CharacterPicker({
  selected,
  story,
  storyName,
  beaten,
  onlyBeaten = false,
  onSelect,
  onReset,
  onBack
}: CharacterPickerProps) {
  const [confirming, setConfirming] = useState(false)
  const { members } = story
  const open = openMembers(story, beaten)
  const next = nextMember(story, beaten)
  const beatenCount = members.filter(({ id }) => beaten.includes(id)).length
  const progress = onlyBeaten
    ? `勝った相手 ${beatenCount} 人から選べます。ストーリーで勝つと増えます。`
    : next
      ? `勝つと、次の相手が開きます。${beatenCount} 人に勝ちました（全 ${members.length} 人）。`
      : `全員に勝ちました（全 ${members.length} 人）。どの相手とも、何度でも対局できます。`

  const picker = (
    <Dialog
      open
      title="相手を選ぶ"
      className="game-start-dialog character-picker"
      message={`${storyName ? `${storyName}。` : ''}${progress}${storyText(story.id).notice ?? ''}`}
      onClose={onBack}
      actions={
        <>
          {!onlyBeaten && (
            <Button
              kind="quiet"
              className="character-picker__reset"
              disabled={beatenCount === 0}
              onClick={() => setConfirming(true)}
            >
              進行をリセット
            </Button>
          )}
          <Button onClick={onBack}>戻る</Button>
        </>
      }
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
            <span>{onlyBeaten ? '勝った' : '開いた'}相手から</span>
          </button>
        </li>
        {members
          .filter(({ id }) => !onlyBeaten || beaten.includes(id))
          .map((member) => (
            <li key={member.id}>
              {open.includes(member) ? (
                <OpenCard
                  member={member}
                  mark={
                    onlyBeaten
                      ? null
                      : beaten.includes(member.id)
                        ? 'beaten'
                        : member === next
                          ? 'next'
                          : null
                  }
                  selected={selected === member.id}
                  onSelect={onSelect}
                />
              ) : (
                <LockedCard level={member.level} />
              )}
            </li>
          ))}
      </ul>
    </Dialog>
  )

  return (
    <>
      {picker}
      <ConfirmDialog
        open={confirming}
        title="進行をリセットしますか？"
        message={`「${storyText(story.id).name}」で ${beatenCount} 人に勝った記録を消し、1 人目からやり直します。元に戻せません。対局履歴と達成は、そのまま残ります。`}
        confirmLabel="リセットする"
        danger
        onConfirm={onReset}
        onCancel={() => setConfirming(false)}
      />
    </>
  )
}

const MARKS = { beaten: '勝ち', next: '次の相手' } as const

function OpenCard({
  member,
  mark,
  selected,
  onSelect
}: {
  member: CpuCharacter
  mark: keyof typeof MARKS | null
  selected: boolean
  onSelect: CharacterPickerProps['onSelect']
}) {
  return (
    <button
      type="button"
      className="character-card"
      aria-pressed={selected}
      onClick={() => onSelect(member.id)}
    >
      {mark && (
        <span className={`character-card__mark character-card__mark--${mark}`}>{MARKS[mark]}</span>
      )}
      <CpuAvatar character={member} kind="full" />
      <strong>{characterText(member).name}</strong>
      <ProfileLine text={profileText(member)} />
    </button>
  )
}

/** まだ開いていない相手。だれかが分かるものは、読み上げにも要素にも出さない */
function LockedCard({ level }: Pick<CpuCharacter, 'level'>) {
  return (
    <button
      type="button"
      className="character-card character-card--locked"
      disabled
      aria-label={`まだ開いていない相手、レベル ${level}`}
    >
      <span className="character-card__lock">
        <LockIcon />
      </span>
      <strong>？？？</strong>
      <span>レベル {level}</span>
    </button>
  )
}
