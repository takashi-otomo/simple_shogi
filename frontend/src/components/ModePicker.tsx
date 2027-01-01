import type { Notice } from '../application/ports/noticeBoard'
import type { Story } from '../domain/cpu/story'
import { nextMember } from '../domain/record/storyProgress'
import type { PlayMode } from '../domain/settings/playMode'
import { characterText } from '../presentation/cpuCharacters'
import { PLAY_MODE_NAMES, playModeGuide, storyGuide } from '../presentation/playModeText'
import { BellIcon, UnreadMark } from './BellIcon'
import { Button } from './Button'
import { CpuAvatar } from './CpuAvatar'
import { Dialog } from './Dialog'
import { Notices } from './Notices'
import './ModePicker.css'

const OTHER_MODES = ['cpu', 'human', 'watch', 'tsume'] as const

export interface ModePickerProps {
  open: boolean
  /** いま選んであるストーリー */
  story: Story
  /** 勝った人物の id */
  beaten: readonly string[]
  /** 離れた人と指せる版か */
  playsOnline?: boolean
  /** 運営からのお知らせ */
  notices?: readonly Notice[]
  /** 読んでいない通知があるときに渡すと、一覧を開くボタンを出す */
  onOpenInbox?: () => void
  onSelect: (mode: PlayMode | 'tsume') => void
  onClose: () => void
}

/** 遊び方を 5 つから選ぶ画面。ストーリーを主役にする（デザイン CX-049） */
export function ModePicker({
  open,
  story,
  beaten,
  playsOnline = false,
  notices = [],
  onOpenInbox,
  onSelect,
  onClose
}: ModePickerProps) {
  const next = nextMember(story, beaten)
  const face = next ?? story.members[story.members.length - 1]
  const beatenCount = story.members.filter(({ id }) => beaten.includes(id)).length
  return (
    <Dialog
      open={open}
      title="遊び方を選ぶ"
      className="mode-picker"
      initialFocus="content"
      onClose={onClose}
      actions={<Button onClick={onClose}>閉じる</Button>}
    >
      <Notices notices={notices} />
      <div className="mode-picker__modes">
        <button
          type="button"
          className="mode-picker__mode mode-picker__mode--story"
          data-mode="story"
          onClick={() => onSelect('story')}
        >
          <CpuAvatar character={face} />
          <span className="mode-picker__text">
            <strong>{PLAY_MODE_NAMES.story}</strong>
            <span>ひとりずつ対局して、次の相手を開こう</span>
            <span>{storyGuide(beatenCount, next && characterText(next).name)}</span>
          </span>
        </button>
        {OTHER_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            className="mode-picker__mode"
            data-mode={mode}
            onClick={() => onSelect(mode)}
          >
            <span className="mode-picker__text">
              <strong>{PLAY_MODE_NAMES[mode]}</strong>
              <span>{playModeGuide(mode, beatenCount, playsOnline)}</span>
            </span>
          </button>
        ))}
      </div>
      {/* 見た目は見出しの右。開いたときにストーリーが選ばれるよう、後ろに書く */}
      {onOpenInbox && (
        <button
          type="button"
          className="mode-picker__inbox"
          aria-label="未読の通知を開く"
          onClick={onOpenInbox}
        >
          <span>
            <BellIcon size={18} />
            <UnreadMark />
          </span>
          未読の通知
        </button>
      )}
    </Dialog>
  )
}
