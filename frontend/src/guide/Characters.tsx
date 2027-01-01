import { useEffect, useRef, type ReactNode } from 'react'
import { Button } from '../components/Button'
import { CpuAvatar } from '../components/CpuAvatar'
import { LockIcon } from '../components/LockIcon'
import { beyondId, type CpuCharacter } from '../domain/cpu/character'
import { HIGHER_LEVELS, LAST_LEVEL } from '../domain/cpu/levels'
import type { Story } from '../domain/cpu/story'
import { findBeyond, type Beyond, type KeptKifu } from '../domain/record/beyond'
import { openMembers } from '../domain/record/storyProgress'
import { characterText, profileText, storyText } from '../presentation/cpuCharacters'
import {
  hideNames,
  relationsOf,
  UNKNOWN_NAME,
  type StoryProfiles
} from '../presentation/stories/profile'
import { Heard } from './Heard'
import { StoryPlace } from './StoryPlace'
import { CHARACTER_BLOCK_ID } from './charactersSection'
import './Characters.css'

const nameOf = (member: CpuCharacter) => characterText(member).name

/** 人物の章。一覧から 1 人を選ぶと、下に紹介を出す。まだ開いていない相手のことは、何も出さない */
export function Characters({
  story,
  beaten,
  beyond,
  profiles,
  selectedId,
  onSelect,
  onPlay
}: {
  story: Story
  beaten: readonly string[]
  /** レベル 20 の先の相手。いないストーリーでは省く */
  beyond?: Beyond
  profiles: StoryProfiles
  selectedId: string | null
  onSelect: (id: string) => void
  onPlay: (kifu: KeptKifu) => void
}) {
  const open = openMembers(story, beaten)
  const selected = open.find(({ id }) => id === selectedId)
  const guest = selectedId ? findBeyond(beyond, selectedId) : undefined
  const selectedCard = useRef<HTMLButtonElement>(null)
  const hidden = profiles.namesInText
    ? story.members.filter((member) => !open.includes(member)).map(nameOf)
    : []
  const { name: storyName, notice } = storyText(story.id)

  const backToCard = () => selectedCard.current?.focus()
  /** 一覧の 1 枚。まだ開いていない相手は、鍵にする */
  const card = (id: string, level: number | null, member: CpuCharacter | undefined) =>
    member ? (
      <li key={id}>
        <button
          type="button"
          ref={id === selectedId ? selectedCard : undefined}
          className="guide__character"
          aria-pressed={id === selectedId}
          onClick={() => onSelect(id)}
        >
          <CpuAvatar character={member} kind="face" />
          <strong>{nameOf(member)}</strong>
          <span>レベル {level}</span>
        </button>
      </li>
    ) : (
      <li key={id} className="guide__character guide__character--locked">
        <span className="guide__character-lock">
          <LockIcon />
        </span>
        <strong aria-label="まだ開いていない相手">{UNKNOWN_NAME}</strong>
        {level && <span>レベル {level}</span>}
      </li>
    )
  const last = findBeyond(beyond, beyondId(LAST_LEVEL))

  return (
    <>
      <div className="guide__story">
        <div>
          <p className="guide__story-name">{storyName}</p>
          <p>{hideNames(profiles.setting, hidden)}</p>
          {notice && <p>{notice}</p>}
        </div>
        <StoryPlace story={story} open={open} />
      </div>
      <ul className="guide__characters" aria-label="人物の一覧">
        {story.members.map((member) =>
          card(member.id, member.level, open.includes(member) ? member : undefined)
        )}
      </ul>
      {beyond && beyond.people.length > 0 && (
        <div className="guide__beyond">
          <h4>この先の相手</h4>
          <ul className="guide__characters" aria-label="この先の相手">
            {HIGHER_LEVELS.map((level) =>
              card(beyondId(level), level, findBeyond(beyond, beyondId(level)))
            )}
            {card(beyondId(LAST_LEVEL), last ? LAST_LEVEL : null, last)}
          </ul>
        </div>
      )}
      {guest && (
        <GuestProfile
          key={guest.id}
          guest={guest}
          beyond={beyond}
          onBack={backToCard}
          onPlay={onPlay}
        />
      )}
      {selected && (
        <Profile
          key={selected.id}
          member={selected}
          open={open}
          hidden={hidden}
          profiles={profiles}
          beyond={beyond}
          onBack={backToCard}
          onPlay={onPlay}
        />
      )}
    </>
  )
}

/** 紹介の枠。選んだら、一覧の下の紹介まで移る */
function ProfileBlock({
  name,
  onBack,
  children
}: {
  name: string
  onBack: () => void
  children: ReactNode
}) {
  const block = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    block.current?.scrollIntoView?.()
  }, [])
  return (
    <div
      ref={block}
      id={CHARACTER_BLOCK_ID}
      className="guide__tactic-block"
      role="group"
      aria-label={`${name}の紹介`}
    >
      <div className="guide__tactic-header">
        <div className="guide__tactic-header-row">
          <h4 ref={heading} tabIndex={-1} className="guide__character-name">
            {name}
          </h4>
          <Button size="sm" onClick={onBack}>
            人物一覧へ戻る
          </Button>
        </div>
      </div>
      <div className="guide__profile">{children}</div>
    </div>
  )
}

/** この先の相手の紹介。中身は、勝ち進みに合わせてサーバーから届いた分だけ（デザイン 20j・20k・M7h） */
function GuestProfile({
  guest,
  beyond,
  onBack,
  onPlay
}: {
  guest: CpuCharacter
  beyond?: Beyond
  onBack: () => void
  onPlay: (kifu: KeptKifu) => void
}) {
  const reading = beyond?.readings?.[guest.id]
  return (
    <ProfileBlock name={nameOf(guest)} onBack={onBack}>
      <CpuAvatar character={guest} kind="full" />
      <div className="guide__profile-lead">
        {reading?.fullName && <p>{reading.fullName}</p>}
        <p className="guide__profile-sub">{`${profileText(guest)}・平手`}</p>
      </div>
      {reading && reading.facts.length > 0 && (
        <dl className="guide__profile-list">
          {reading.facts.map(({ term, text }) => (
            <Item key={term} term={term}>
              {text ?? <span className="guide__blank" role="img" aria-label="空欄" />}
            </Item>
          ))}
        </dl>
      )}
      <Heard character={guest} reading={reading} onPlay={onPlay} />
    </ProfileBlock>
  )
}

function Profile({
  member,
  open,
  hidden,
  profiles,
  beyond,
  onBack,
  onPlay
}: {
  member: CpuCharacter
  open: readonly CpuCharacter[]
  /** 文の中で「？？？」にする、まだ開いていない相手の名前 */
  hidden: readonly string[]
  profiles: StoryProfiles
  beyond?: Beyond
  onBack: () => void
  onPlay: (kifu: KeptKifu) => void
}) {
  const reading = beyond?.readings?.[member.id]
  const profile = profiles.characters[member.id]
  const show = (text: string) => hideNames(text, hidden)
  const relations = relationsOf(profiles.relations, member.id).map(({ label, others }) => {
    const names = others.map((id) => {
      const other = open.find((candidate) => candidate.id === id)
      return other ? nameOf(other) : UNKNOWN_NAME
    })
    return `${label}：${names.join('・')}`
  })

  return (
    <ProfileBlock name={nameOf(member)} onBack={onBack}>
      <CpuAvatar character={member} kind="full" />
      <div className="guide__profile-lead">
        <p>{`${profile.fullName}（${profile.reading}）`}</p>
        <p className="guide__profile-sub">{profileText(member)}</p>
        <p>{show(profile.personality)}</p>
      </div>
      <dl className="guide__profile-list">
        <Item term="年齢">{show(profile.age)}</Item>
        <Item term={profiles.workTerm}>{show(profile.work)}</Item>
        <Item term="将棋を始めたきっかけ">{show(profile.origin)}</Item>
        <Item term="好きなもの">{show(profile.likes)}</Item>
        <Item term="苦手なもの">{show(profile.dislikes)}</Item>
        {relations.length > 0 && (
          <Item term="つながり">
            {relations.map((text, index) => (
              <span key={index} className="guide__relation">
                {text}
              </span>
            ))}
          </Item>
        )}
      </dl>
      {reading && <Heard character={member} reading={reading} onPlay={onPlay} />}
    </ProfileBlock>
  )
}

function Item({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt>{term}</dt>
      <dd>{children}</dd>
    </div>
  )
}
