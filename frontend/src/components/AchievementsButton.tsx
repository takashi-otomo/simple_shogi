import { useState } from 'react'
import type { AchievementRepository } from '../domain/record/achievementRepository'
import { ACHIEVEMENT_IDS, emptyProgress } from '../domain/record/achievements'
import { achievementName, achievementState } from '../presentation/achievementText'
import { Button } from './Button'
import { Dialog } from './Dialog'
import './Achievements.css'

/** 「達成を見る」のボタンと、全種類の一覧のダイアログ */
export function AchievementsButton({ repository }: { repository: AchievementRepository }) {
  const [open, setOpen] = useState(false)
  // 開いている間に対局や削除で変わらないので、描くたびに読む
  const achieved = open ? (repository.load() ?? emptyProgress).achieved : {}
  const count = Object.keys(achieved).length
  return (
    <>
      <Button kind="quiet" size="sm" className="achievements-button" onClick={() => setOpen(true)}>
        達成を見る
      </Button>
      <Dialog
        open={open}
        title="達成"
        message={`達成 ${count} / ${ACHIEVEMENT_IDS.length}`}
        className="achievements-dialog"
        onClose={() => setOpen(false)}
        actions={<Button onClick={() => setOpen(false)}>閉じる</Button>}
      >
        <ul className="achievements-list">
          {ACHIEVEMENT_IDS.map((id) => (
            <li key={id} data-achieved={id in achieved}>
              <span className="achievements-list__name">{achievementName(id)}</span>
              <span className="achievements-list__state">{achievementState(achieved[id])}</span>
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  )
}
