import type { StoryId } from '../../domain/cpu/character'
import { GIRLS_SCHOOL_PROFILES } from './girlsSchoolProfiles'
import { KOMOREBI_PROFILES } from './komorebiProfiles'
import type { StoryProfiles } from './profile'

/** 遊び方で人物を紹介できるストーリー。文を書き出したら、ここに足す */
const PROFILES: Readonly<Partial<Record<StoryId, StoryProfiles>>> = {
  komorebi: KOMOREBI_PROFILES,
  'girls-school': GIRLS_SCHOOL_PROFILES
}

export const storyProfiles = (story: StoryId): StoryProfiles | undefined => PROFILES[story]
