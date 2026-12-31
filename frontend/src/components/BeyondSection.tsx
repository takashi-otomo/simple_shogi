import { beyondId, type CpuCharacter } from '../domain/cpu/character'
import { HIGHER_LEVELS, LAST_LEVEL } from '../domain/cpu/levels'
import { findBeyond, type Beyond } from '../domain/record/beyond'
import type { Story } from '../domain/cpu/story'
import { masterLevels, wornBy, type Badges } from '../domain/record/storyProgress'
import { UNKNOWN_NAME } from '../presentation/beyondText'
import { characterText, profileText } from '../presentation/cpuCharacters'
import { BadgeSlots } from './ChallengeBadge'
import { CpuAvatar } from './CpuAvatar'
import { PersonShadow } from './PersonShadow'
import './BeyondSection.css'

export interface BeyondSectionProps {
  beyond: Beyond
  story: Story
  /** このストーリーのバッジ */
  badges: Badges
  selected: string
  onSelect: (id: string) => void
}

/** 相手の一覧の下に置く、レベル 20 の先の相手（デザイン 02zo・02zp・M3l・M3m） */
export function BeyondSection({ beyond, story, badges, selected, onSelect }: BeyondSectionProps) {
  const { people, record } = beyond
  const appeared = people.length > 0
  const reached = masterLevels(story, badges).every(({ mastered }) => mastered)
  const last = findBeyond(beyond, beyondId(LAST_LEVEL))
  const card = (person: CpuCharacter) => (
    <button
      type="button"
      className="character-card"
      aria-pressed={selected === person.id}
      onClick={() => onSelect(person.id)}
    >
      <CpuAvatar character={person} kind="full" />
      <strong>{characterText(person).name}</strong>
      <span>{profileText(person)}</span>
      {person !== last && <BadgeSlots worn={wornBy(record.badges, person.id)} />}
    </button>
  )
  const mastered = story.members.filter(({ id }) => badges.master?.includes(id)).length
  const beyondMastered = HIGHER_LEVELS.filter((level) =>
    record.badges.master?.includes(beyondId(level))
  ).length

  return (
    <section className="beyond" aria-label="この先の相手">
      <h3>この先の相手</h3>
      <p>
        {appeared
          ? '1 人ずつ、順に現れます。'
          : reached
            ? 'サーバーにつながると、1 人目が現れます。'
            : 'レベル 1〜20 のすべてで達人を達成すると、1 人目が現れます。'}
      </p>
      <ul className="beyond__list">
        {HIGHER_LEVELS.map((level) => {
          const person = findBeyond(beyond, beyondId(level))
          return (
            <li key={level}>
              {person ? (
                card(person)
              ) : (
                <div className="character-card character-card--locked">
                  <PersonShadow faint />
                  <strong>{UNKNOWN_NAME}</strong>
                  <span>レベル {level}</span>
                  {appeared && <span>前の相手に勝つと現れます</span>}
                </div>
              )}
            </li>
          )
        })}
        {appeared && (
          <li className="beyond__last">
            {last ? (
              card(last)
            ) : (
              <div className="character-card character-card--locked">
                <PersonShadow faint />
                <p>
                  <strong>{UNKNOWN_NAME}</strong>
                  <span>全員に達人のバッジが着くと、最後の 1 人が現れます。</span>
                </p>
                <p>
                  <span>
                    レベル 1〜20{' '}
                    <b>
                      {mastered} / {story.members.length} 人
                    </b>
                  </span>
                  <span>
                    この先の相手{' '}
                    <b>
                      {beyondMastered} / {HIGHER_LEVELS.length} 人
                    </b>
                  </span>
                </p>
              </div>
            )}
          </li>
        )}
      </ul>
    </section>
  )
}
