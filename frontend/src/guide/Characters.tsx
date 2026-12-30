import { useEffect, useRef, type ReactNode } from 'react'
import { Button } from '../components/Button'
import { CpuAvatar } from '../components/CpuAvatar'
import { LockIcon } from '../components/LockIcon'
import type { CpuCharacter } from '../domain/cpu/character'
import type { Story } from '../domain/cpu/story'
import { openMembers } from '../domain/record/storyProgress'
import { characterText, profileText, storyText } from '../presentation/cpuCharacters'
import {
  hideNames,
  relationsOf,
  UNKNOWN_NAME,
  type StoryProfiles
} from '../presentation/stories/profile'
import { CHARACTER_BLOCK_ID } from './charactersSection'
import './Characters.css'

const nameOf = (member: CpuCharacter) => characterText(member).name

/** 人物の章。一覧から 1 人を選ぶと、下に紹介を出す。まだ開いていない相手のことは、何も出さない */
export function Characters({
  story,
  beaten,
  profiles,
  selectedId,
  onSelect
}: {
  story: Story
  beaten: readonly string[]
  profiles: StoryProfiles
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const open = openMembers(story, beaten)
  const selected = open.find(({ id }) => id === selectedId)
  const selectedCard = useRef<HTMLButtonElement>(null)
  const hidden = profiles.namesInText
    ? story.members.filter((member) => !open.includes(member)).map(nameOf)
    : []
  const { name: storyName, notice } = storyText(story.id)

  return (
    <>
      <p className="guide__story-name">{storyName}</p>
      <p>{hideNames(profiles.setting, hidden)}</p>
      {notice && <p>{notice}</p>}
      <ul className="guide__characters" aria-label="人物の一覧">
        {story.members.map((member) =>
          open.includes(member) ? (
            <li key={member.id}>
              <button
                type="button"
                ref={member === selected ? selectedCard : undefined}
                className="guide__character"
                aria-pressed={member === selected}
                onClick={() => onSelect(member.id)}
              >
                <CpuAvatar character={member} kind="face" />
                <strong>{nameOf(member)}</strong>
                <span>レベル {member.level}</span>
              </button>
            </li>
          ) : (
            <li key={member.id} className="guide__character guide__character--locked">
              <span className="guide__character-lock">
                <LockIcon />
              </span>
              <strong aria-label="まだ開いていない相手">{UNKNOWN_NAME}</strong>
              <span>レベル {member.level}</span>
            </li>
          )
        )}
      </ul>
      {selected && (
        <Profile
          key={selected.id}
          member={selected}
          open={open}
          hidden={hidden}
          profiles={profiles}
          onBack={() => selectedCard.current?.focus()}
        />
      )}
    </>
  )
}

function Profile({
  member,
  open,
  hidden,
  profiles,
  onBack
}: {
  member: CpuCharacter
  open: readonly CpuCharacter[]
  /** 文の中で「？？？」にする、まだ開いていない相手の名前 */
  hidden: readonly string[]
  profiles: StoryProfiles
  onBack: () => void
}) {
  const block = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // 選んだら、一覧の下の紹介まで移る
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    block.current?.scrollIntoView?.()
  }, [])

  const name = nameOf(member)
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
      <div className="guide__profile">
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
      </div>
    </div>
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
