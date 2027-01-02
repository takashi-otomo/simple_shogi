import { useRef, useState } from 'react'
import { GUIDE_SPEEDS, type GuideSpeed } from '../../application/ports/guideHelper'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { SPEED_LABELS } from './speed'
import { useSpeech } from './useSpeech'
import './HelperSettings.css'

const SAMPLE = {
  line: {
    pose: 'talk',
    text: '駒を選んで、動かしてみよう。',
    yomi: 'こまおえらんで、うごかしてみよう。'
  }
} as const

/** 案内役の設定。選ぶとすぐに変わり、その速さで見本を 1 回流す */
export function HelperSettings({
  speed,
  onSpeed,
  animates,
  onClose
}: {
  speed: GuideSpeed
  onSpeed: (speed: GuideSpeed) => void
  animates: boolean
  onClose: () => void
}) {
  const [sample, setSample] = useState<{ line: typeof SAMPLE.line }>(SAMPLE)
  const { typed, rest } = useSpeech(sample, {
    animates,
    speed,
    held: false,
    rig: useRef(null),
    onSpoken: () => {}
  })

  return (
    <Dialog
      open
      title="案内役の設定"
      className="helper-settings"
      onClose={onClose}
      closeOnBackdrop
      actions={<Button onClick={onClose}>閉じる</Button>}
    >
      <fieldset className="helper-settings__speeds">
        <legend>文字の速さ</legend>
        {GUIDE_SPEEDS.map((choice) => (
          <label key={choice}>
            <input
              type="radio"
              name="guide-speed"
              checked={choice === speed}
              onChange={() => {
                onSpeed(choice)
                setSample({ ...SAMPLE })
              }}
            />
            {SPEED_LABELS[choice]}
          </label>
        ))}
      </fieldset>
      <p className="helper-settings__sample" data-testid="speed-sample">
        <span>{typed}</span>
        <span className="helper-dock__hidden">{rest}</span>
      </p>
    </Dialog>
  )
}
