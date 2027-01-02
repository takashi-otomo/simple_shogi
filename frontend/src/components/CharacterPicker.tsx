import { useState } from 'react'
import type { Beyond } from '../domain/record/beyond'
import type { Challenge } from '../domain/cpu/challenge'
import type { CpuCharacter } from '../domain/cpu/character'
import type { Story } from '../domain/cpu/story'
import {
  challengesOpen,
  masterLevels,
  missingFor,
  nextMember,
  openMembers,
  wornBy,
  type Badges
} from '../domain/record/storyProgress'
import type { CpuSettings } from '../domain/settings/types'
import { CHALLENGE_NAMES, missingText, termsName } from '../presentation/challengeText'
import { morph } from '../hooks/morph'
import { characterText, profileText, storyText } from '../presentation/cpuCharacters'
import { BeyondSection } from './BeyondSection'
import { Button } from './Button'
import { BadgeSlots } from './ChallengeBadge'
import { ConfirmDialog } from './ConfirmDialog'
import { CpuAvatar } from './CpuAvatar'
import { Dialog } from './Dialog'
import { LockIcon } from './LockIcon'
import { MasterLevels } from './MasterLevels'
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
  /** 選んである縛り。あれば、条件とバッジを出し、相手を 1 人に決めてもらう */
  challenge?: Challenge | null
  badges?: Badges
  /** レベル 20 の先の相手。いないストーリーでは省く */
  beyond?: Beyond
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
  challenge = null,
  badges = {},
  beyond,
  onSelect,
  onReset,
  onBack
}: CharacterPickerProps) {
  const [confirming, setConfirming] = useState(false)
  const { members } = story
  const open = openMembers(story, beaten)
  const next = nextMember(story, beaten)
  const beatenCount = members.filter(({ id }) => beaten.includes(id)).length
  const missing = (id: string) => (challenge ? missingFor(challenge, badges, id) : [])
  const progress =
    challenge === 'master'
      ? `${CHALLENGE_NAMES.master}。早指しと駒落ちのバッジがそろった人物に挑めます。`
      : challenge
        ? `${CHALLENGE_NAMES[challenge]}。勝つと、その人物にバッジが着きます。`
        : onlyBeaten
          ? `勝った相手 ${beatenCount} 人から選べます。ストーリーで勝つと増えます。`
          : next
            ? `勝つと、次の相手が開きます。${beatenCount} 人に勝ちました（全 ${members.length} 人）。`
            : beyond && beyond.people.length > 0
              ? '平手。挑みたい相手を選びます。'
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
          {!onlyBeaten && !challenge && (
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
      {challenge === 'master' && <MasterLevels levels={masterLevels(story, badges)} />}
      <div className="character-picker__scroll">
        <ul className="character-picker__list">
          {!challenge && (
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
          )}
          {members
            .filter(({ id }) => !onlyBeaten || beaten.includes(id))
            .map((member) => (
              <li key={member.id}>
                {open.includes(member) ? (
                  <OpenCard
                    member={member}
                    mark={
                      onlyBeaten || challenge
                        ? null
                        : beaten.includes(member.id)
                          ? 'beaten'
                          : member === next
                            ? 'next'
                            : null
                    }
                    profile={
                      missing(member.id).length > 0
                        ? `レベル ${member.level}・${missingText(missing(member.id))}`
                        : challenge
                          ? `レベル ${member.level}・${termsName(challenge === 'master' ? 'handicap' : challenge, member.level)}`
                          : profileText(member)
                    }
                    disabled={missing(member.id).length > 0}
                    worn={challenge ? wornBy(badges, member.id) : null}
                    selected={selected === member.id}
                    onSelect={onSelect}
                  />
                ) : (
                  <LockedCard level={member.level} />
                )}
              </li>
            ))}
        </ul>
        {beyond && !onlyBeaten && challengesOpen(story, beaten) && (
          <BeyondSection
            beyond={beyond}
            story={story}
            badges={badges}
            selected={selected}
            onSelect={onSelect}
          />
        )}
      </div>
    </Dialog>
  )

  return (
    <>
      {picker}
      <ConfirmDialog
        open={confirming}
        title="進行をリセットしますか？"
        message={`「${storyText(story.id).name}」で ${beatenCount} 人に勝った記録と、着いたバッジを消し、1 人目からやり直します。元に戻せません。対局履歴と達成は、そのまま残ります。`}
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
  profile,
  worn,
  selected,
  disabled,
  onSelect
}: {
  member: CpuCharacter
  profile: string
  /** 着いているバッジ。バッジを出さないときは null */
  worn: readonly Challenge[] | null
  mark: keyof typeof MARKS | null
  selected: boolean
  /** バッジが足りず、まだ挑めないか */
  disabled: boolean
  onSelect: CharacterPickerProps['onSelect']
}) {
  return (
    <button
      type="button"
      className="character-card"
      aria-pressed={selected}
      disabled={disabled}
      onClick={({ currentTarget }) =>
        morph(
          currentTarget.querySelector<HTMLElement>('.cpu-avatar'),
          () => onSelect(member.id),
          () => document.querySelector<HTMLElement>('.game-start-cpu-profile .cpu-avatar')
        )
      }
    >
      {mark && (
        <span className={`character-card__mark character-card__mark--${mark}`}>{MARKS[mark]}</span>
      )}
      <CpuAvatar character={member} kind="full" />
      <strong>{characterText(member).name}</strong>
      <ProfileLine text={profile} />
      {worn && <BadgeSlots worn={worn} />}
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
