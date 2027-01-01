import { line, talk } from '../helper/line'
import type { HelperLine, HelperTalk } from '../helper/types'
import { ITOHA_TALKS } from '../itoha/talks'

/** 交代したときの名乗り。名前が決まるまでの仮のもの */
export const FULLBODY_HELLO: HelperLine = {
  pose: 'cheer',
  text: '新しい案内役です。名前は、まだありません。よろしくお願いします。',
  yomi: 'あたらしいあんないやくです。なまえわ、まだありません。よろしくおねがいします。'
}

/** 図の id ごとの説明。人柄が決まるまで、名乗る所のほかはイトハのせりふを借りる */
export const FULLBODY_TALKS: Record<string, HelperTalk> = {
  ...ITOHA_TALKS,
  'start-dialog': talk(
    line(
      'cheer',
      'こんにちは。対局の遊び方は、この画面で選べますよ。',
      'こんにちわ。たいきょくのあそびかたわ、このがめんでえらべますよ。'
    ),
    ...ITOHA_TALKS['start-dialog'].points
  )
}
