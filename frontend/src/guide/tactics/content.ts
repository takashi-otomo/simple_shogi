/**
 * 戦法ガイドの内容。場面は「指し手の列（sequences.ts）の何手目まで指した局面か」と
 * 注釈（tacticMarks + cell / hand）だけで書く。画像・アプリ内の表示・Markdown はこの定義から作る。
 */
import { cell, tacticMarks } from '../targets'
import type { GuideTactic } from '../types'

export const GUIDE_TACTICS: GuideTactic[] = [
  {
    id: 'bougin',
    title: '棒銀',
    summary: '銀を棒のようにまっすぐ進めて、相手の陣地を攻める戦法です。',
    scenes: [
      {
        id: 'bougin-01',
        ply: 3,
        title: '飛車先の歩を伸ばす',
        body: ['まず飛車の前の歩を、２五まで進めます。'],
        highlights: tacticMarks([cell('２五', '歩'), '２五まで進めた歩']),
        alt: '先手が２六、２五と歩を進めた局面'
      },
      {
        id: 'bougin-02',
        ply: 5,
        title: '銀を３八に上げる',
        body: ['３九の銀を、３八に上げて攻めの準備をします。'],
        highlights: tacticMarks([cell('３八', '銀'), '３八に上がった銀']),
        alt: '先手が銀を３八に上げた局面'
      },
      {
        id: 'bougin-03',
        ply: 7,
        title: '銀を２七へ',
        body: ['銀を２七に進め、２五の歩の後ろに付けます。'],
        highlights: tacticMarks(
          [cell('２七', '銀'), '２七に進んだ銀'],
          [cell('２五', '歩'), '銀が後ろから支える歩']
        ),
        alt: '先手の銀が２七に進み、２五の歩を支えている局面'
      }
    ]
  }
]
