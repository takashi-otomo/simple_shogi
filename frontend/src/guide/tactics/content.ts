/**
 * 戦法ガイドの内容。場面は「指し手の列（sequences.ts）の何手目まで指した局面か」と
 * 注釈（tacticMarks + cell / hand）だけで書く。画像・アプリ内の表示・Markdown はこの定義から作る。
 * 構成案は docs/guide-tactics/<id>.md。cell の 2 つ目は、マスの名前に含まれるはずの「持ち主の駒」
 */
import { cell, hand, tacticMarks } from '../targets'
import type { GuideTactic } from '../types'

export const GUIDE_TACTICS: GuideTactic[] = [
  {
    id: 'bougin',
    title: '棒銀',
    summary: '飛車先の歩を伸ばし、銀を２筋にまっすぐ繰り出して、棒のように攻める居飛車の戦法です。',
    scenes: [
      {
        id: 'bougin-01',
        ply: 1,
        title: '飛車先の歩を突く',
        body: ['棒銀は、飛車の前の歩を突くところから始まります。この歩が攻めの通り道になります。'],
        highlights: tacticMarks(
          [cell('２六', '先手の歩'), '２六の先手の歩'],
          [cell('２八', '先手の飛'), '２八の先手の飛']
        ),
        alt: '飛車先の歩を突くの局面。２六に先手の歩、２八に先手の飛'
      },
      {
        id: 'bougin-02',
        ply: 3,
        title: '歩をもう一つ進める',
        body: ['飛車先の歩を２五まで進めます。次は銀を同じ筋に向かわせる準備です。'],
        highlights: tacticMarks([cell('２五', '先手の歩'), '２五の先手の歩']),
        alt: '歩をもう一つ進めるの局面。２五に先手の歩'
      },
      {
        id: 'bougin-03',
        ply: 5,
        title: '銀を３八に上げる',
        body: ['右側の銀を３八に動かします。ここから２筋へ向かいます。'],
        highlights: tacticMarks([cell('３八', '先手の銀'), '３八の先手の銀']),
        alt: '銀を３八に上げるの局面。３八に先手の銀'
      },
      {
        id: 'bougin-04',
        ply: 7,
        title: '銀を２七へ進める',
        body: ['銀が飛車の前に入りました。銀と飛車が同じ筋に並ぶのが棒銀の形です。'],
        highlights: tacticMarks(
          [cell('２七', '先手の銀'), '２七の先手の銀'],
          [cell('２八', '先手の飛'), '２八の先手の飛']
        ),
        alt: '銀を２七へ進めるの局面。２七に先手の銀、２八に先手の飛'
      },
      {
        id: 'bougin-05',
        ply: 9,
        title: '銀が２六に出る',
        body: ['銀が歩のすぐ後ろまで来ました。歩を突けば、銀が前に出られます。'],
        highlights: tacticMarks(
          [cell('２六', '先手の銀'), '２六の先手の銀'],
          [cell('２五', '先手の歩'), '２五の先手の歩']
        ),
        alt: '銀が２六に出るの局面。２六に先手の銀、２五に先手の歩'
      },
      {
        id: 'bougin-06',
        ply: 11,
        title: '金を７八に寄せる',
        body: ['攻めに出る前に、金を７八に動かして玉の周りを少し固めます。'],
        highlights: tacticMarks([cell('７八', '先手の金'), '７八の先手の金']),
        alt: '金を７八に寄せるの局面。７八に先手の金'
      },
      {
        id: 'bougin-07',
        ply: 13,
        title: '歩を突いて戦いを始める',
        body: ['２四に歩を突き出します。相手の歩に当たり、ここから戦いが始まります。'],
        highlights: tacticMarks(
          [cell('２四', '先手の歩'), '２四の先手の歩'],
          [cell('２六', '先手の銀'), '２六の先手の銀']
        ),
        alt: '歩を突いて戦いを始めるの局面。２四に先手の歩、２六に先手の銀'
      },
      {
        id: 'bougin-08',
        ply: 15,
        title: '銀が前に進む',
        body: ['相手に歩を取られたあと、銀を２五へ進めます。銀の後ろに飛車が控えています。'],
        highlights: tacticMarks(
          [cell('２五', '先手の銀'), '２五の先手の銀'],
          [cell('２八', '先手の飛'), '２八の先手の飛'],
          [cell('２四', '後手の歩'), '２四の後手の歩']
        ),
        alt: '銀が前に進むの局面。２五に先手の銀、２八に先手の飛、２四に後手の歩'
      },
      {
        id: 'bougin-09',
        ply: 17,
        title: '銀で歩を取る',
        body: ['銀で２四の歩を取ります。取った歩は持ち駒になって、あとで打てます。'],
        highlights: tacticMarks(
          [cell('２四', '先手の銀'), '２四の先手の銀'],
          [hand('先手', '歩'), '先手の持ち駒の歩']
        ),
        alt: '銀で歩を取るの局面。２四に先手の銀、先手の持ち駒に歩'
      },
      {
        id: 'bougin-10',
        ply: 19,
        title: '飛車で金を取る',
        body: ['相手の金が銀を取ったので、飛車で取り返します。金が持ち駒に加わりました。'],
        highlights: tacticMarks(
          [cell('２四', '先手の飛'), '２四の先手の飛'],
          [hand('先手', '金'), '先手の持ち駒の金']
        ),
        alt: '飛車で金を取るの局面。２四に先手の飛、先手の持ち駒に金'
      },
      {
        id: 'bougin-11',
        ply: 21,
        title: '飛車を戻して形を整える',
        body: ['相手が歩を打って飛車を追いました。飛車を２八に戻して、安全に次へ進みます。'],
        highlights: tacticMarks(
          [cell('２八', '先手の飛'), '２八の先手の飛'],
          [cell('２三', '後手の歩'), '２三の後手の歩']
        ),
        alt: '飛車を戻して形を整えるの局面。２八に先手の飛、２三に後手の歩'
      }
    ]
  },
  {
    id: 'yagura',
    title: '矢倉',
    summary: '銀・金・金を組み合わせた「矢倉囲い」で玉を守りながら戦う、居飛車の代表的な戦法です。',
    scenes: [
      {
        id: 'yagura-01',
        ply: 1,
        title: '角の道を開く',
        body: ['７六に歩を突いて、角の通り道を開きます。矢倉もここから始まります。'],
        highlights: tacticMarks(
          [cell('７六', '先手の歩'), '７六の先手の歩'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '角の道を開くの局面。７六に先手の歩、８八に先手の角'
      },
      {
        id: 'yagura-02',
        ply: 3,
        title: '６六に歩を突く',
        body: ['６六の歩で、中央を守りながら相手の角の攻めを止めます。矢倉では早めに突きます。'],
        highlights: tacticMarks([cell('６六', '先手の歩'), '６六の先手の歩']),
        alt: '６六に歩を突くの局面。６六に先手の歩'
      },
      {
        id: 'yagura-03',
        ply: 5,
        title: '銀を７八に上げる',
        body: ['右の銀を７八に寄せます。これが矢倉の「銀」の最初の一歩です。'],
        highlights: tacticMarks([cell('７八', '先手の銀'), '７八の先手の銀']),
        alt: '銀を７八に上げるの局面。７八に先手の銀'
      },
      {
        id: 'yagura-04',
        ply: 7,
        title: '銀を７七へ',
        body: ['銀を７七に進めます。７六の歩を後ろから支える、矢倉の要の位置です。'],
        highlights: tacticMarks(
          [cell('７七', '先手の銀'), '７七の先手の銀'],
          [cell('７六', '先手の歩'), '７六の先手の歩']
        ),
        alt: '銀を７七への局面。７七に先手の銀、７六に先手の歩'
      },
      {
        id: 'yagura-05',
        ply: 9,
        title: '角を７九へ引く',
        body: ['角を７九に引いて、玉の通り道を空けます。角は囲いの中に控えます。'],
        highlights: tacticMarks([cell('７九', '先手の角'), '７九の先手の角']),
        alt: '角を７九へ引くの局面。７九に先手の角'
      },
      {
        id: 'yagura-06',
        ply: 11,
        title: '玉を６八に寄せる',
        body: ['玉を６八に動かします。ここから左へ少しずつ寄っていきます。'],
        highlights: tacticMarks([cell('６八', '先手の王'), '６八の先手の王']),
        alt: '玉を６八に寄せるの局面。６八に先手の王'
      },
      {
        id: 'yagura-07',
        ply: 15,
        title: '玉を８八に入れる',
        body: ['玉が８八まで来ました。端に近い、守りの固い場所です。'],
        highlights: tacticMarks(
          [cell('８八', '先手の王'), '８八の先手の王'],
          [cell('７九', '先手の角'), '７九の先手の角']
        ),
        alt: '玉を８八に入れるの局面。８八に先手の王、７九に先手の角'
      },
      {
        id: 'yagura-08',
        ply: 17,
        title: '金を７八に寄せる',
        body: ['金を７八に動かして、玉のすぐそばを守ります。'],
        highlights: tacticMarks(
          [cell('７八', '先手の金'), '７八の先手の金'],
          [cell('８八', '先手の王'), '８八の先手の王']
        ),
        alt: '金を７八に寄せるの局面。７八に先手の金、８八に先手の王'
      },
      {
        id: 'yagura-09',
        ply: 21,
        title: 'もう一枚の金を６七へ',
        body: ['金を６七に上げて、矢倉囲いが整いました。７八の金と６七の金が斜めにつながります。'],
        highlights: tacticMarks(
          [cell('６七', '先手の金'), '６七の先手の金'],
          [cell('７八', '先手の金'), '７八の先手の金'],
          [cell('７七', '先手の銀'), '７七の先手の銀']
        ),
        alt: 'もう一枚の金を６七への局面。６七に先手の金、７八に先手の金、７七に先手の銀'
      },
      {
        id: 'yagura-10',
        ply: 23,
        title: '銀を４八へ',
        body: ['左の銀を４八に動かして、全体のバランスを整えます。'],
        highlights: tacticMarks([cell('４八', '先手の銀'), '４八の先手の銀']),
        alt: '銀を４八への局面。４八に先手の銀'
      },
      {
        id: 'yagura-11',
        ply: 25,
        title: '五筋の歩を突く',
        body: ['５六に歩を突いて、中央に力を加えます。囲いができたら次は攻めの準備です。'],
        highlights: tacticMarks([cell('５六', '先手の歩'), '５六の先手の歩']),
        alt: '五筋の歩を突くの局面。５六に先手の歩'
      },
      {
        id: 'yagura-12',
        ply: 26,
        title: '後手も矢倉に組む',
        body: ['後手も同じ形に組みました（玉が２二、銀が３三、金が３二）。矢倉どうしの戦いです。'],
        highlights: tacticMarks(
          [cell('２二', '後手の王'), '２二の後手の王'],
          [cell('３三', '後手の銀'), '３三の後手の銀'],
          [cell('３二', '後手の金'), '３二の後手の金']
        ),
        alt: '後手も矢倉に組むの局面。２二に後手の王、３三に後手の銀、３二に後手の金'
      }
    ]
  },
  {
    id: 'kakugawari',
    title: '角換わり腰掛け銀',
    summary: '序盤に角を取り合い、お互いが持ち駒に角を持つ居飛車の戦法です。',
    scenes: [
      {
        id: 'kakugawari-01',
        ply: 1,
        title: '角の道を開く',
        body: ['７六に歩を突いて、角の道を開きます。'],
        highlights: tacticMarks(
          [cell('７六', '先手の歩'), '７六の先手の歩'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '角の道を開くの局面。７六に先手の歩、８八に先手の角'
      },
      {
        id: 'kakugawari-02',
        ply: 3,
        title: '角で相手の角を取る',
        body: ['角で２二の角を取って、成ります。ここから角の取り合いが始まります。'],
        highlights: tacticMarks(
          [cell('２二', '先手の馬'), '２二の先手の馬'],
          [hand('先手', '角'), '先手の持ち駒の角']
        ),
        alt: '角で相手の角を取るの局面。２二に先手の馬、先手の持ち駒に角'
      },
      {
        id: 'kakugawari-03',
        ply: 4,
        title: '銀で取り返す',
        body: ['後手は銀で取り返します。これでお互いが持ち駒に角を持ちます。'],
        highlights: tacticMarks(
          [cell('２二', '後手の銀'), '２二の後手の銀'],
          [hand('先手', '角'), '先手の持ち駒の角'],
          [hand('後手', '角'), '後手の持ち駒の角']
        ),
        alt: '銀で取り返すの局面。２二に後手の銀、先手の持ち駒に角、後手の持ち駒に角'
      },
      {
        id: 'kakugawari-04',
        ply: 5,
        title: '銀を４八に上げる',
        body: ['銀を４八に動かします。腰掛け銀の準備です。'],
        highlights: tacticMarks([cell('４八', '先手の銀'), '４八の先手の銀']),
        alt: '銀を４八に上げるの局面。４八に先手の銀'
      },
      {
        id: 'kakugawari-05',
        ply: 7,
        title: '４六に歩を突く',
        body: ['４六に歩を突きます。この歩の後ろに銀を置くのが「腰掛け」の形です。'],
        highlights: tacticMarks([cell('４六', '先手の歩'), '４六の先手の歩']),
        alt: '４六に歩を突くの局面。４六に先手の歩'
      },
      {
        id: 'kakugawari-06',
        ply: 9,
        title: '銀を４七へ（腰掛け銀）',
        body: [
          '銀を４七に進めて、腰掛け銀が完成します。歩に守られた銀で、攻めにも守りにも使えます。'
        ],
        highlights: tacticMarks(
          [cell('４七', '先手の銀'), '４七の先手の銀'],
          [cell('４六', '先手の歩'), '４六の先手の歩']
        ),
        alt: '銀を４七へ（腰掛け銀）の局面。４七に先手の銀、４六に先手の歩'
      },
      {
        id: 'kakugawari-07',
        ply: 10,
        title: '後手も同じ形に',
        body: ['後手も銀を６三に置きます。先手と同じ形で、向かい合うように組みます。'],
        highlights: tacticMarks(
          [cell('６三', '後手の銀'), '６三の後手の銀'],
          [cell('６四', '後手の歩'), '６四の後手の歩']
        ),
        alt: '後手も同じ形にの局面。６三に後手の銀、６四に後手の歩'
      },
      {
        id: 'kakugawari-08',
        ply: 11,
        title: '金を７八に',
        body: ['金を７八に寄せて、玉の守りを固めます。'],
        highlights: tacticMarks([cell('７八', '先手の金'), '７八の先手の金']),
        alt: '金を７八にの局面。７八に先手の金'
      },
      {
        id: 'kakugawari-09',
        ply: 13,
        title: '玉を６八へ',
        body: ['玉を６八に動かします。持ち駒の角を打たれても困らないよう、形を整えます。'],
        highlights: tacticMarks([cell('６八', '先手の王'), '６八の先手の王']),
        alt: '玉を６八への局面。６八に先手の王'
      },
      {
        id: 'kakugawari-10',
        ply: 15,
        title: '３六に歩を突く',
        body: ['３六に歩を突いて、桂を跳ねる場所を作ります。'],
        highlights: tacticMarks([cell('３六', '先手の歩'), '３六の先手の歩']),
        alt: '３六に歩を突くの局面。３六に先手の歩'
      },
      {
        id: 'kakugawari-11',
        ply: 17,
        title: '桂を３七へ',
        body: ['桂を３七に跳ねます。攻めの駒が増えて、攻撃の準備ができました。'],
        highlights: tacticMarks(
          [cell('３七', '先手の桂'), '３七の先手の桂'],
          [cell('４七', '先手の銀'), '４七の先手の銀']
        ),
        alt: '桂を３七への局面。３七に先手の桂、４七に先手の銀'
      },
      {
        id: 'kakugawari-12',
        ply: 18,
        title: '後手も桂を跳ねる',
        body: [
          '後手も桂を７三に跳ねました。両方とも攻める形が整い、あとは仕掛けのタイミングです。'
        ],
        highlights: tacticMarks(
          [cell('７三', '後手の桂'), '７三の後手の桂'],
          [cell('６三', '後手の銀'), '６三の後手の銀']
        ),
        alt: '後手も桂を跳ねるの局面。７三に後手の桂、６三に後手の銀'
      }
    ]
  },
  {
    id: 'aigakari',
    title: '相掛かり',
    summary: 'お互いが飛車の前の歩を突き合い、飛車を真正面から向かい合わせる居飛車の戦法です。',
    scenes: [
      {
        id: 'aigakari-01',
        ply: 1,
        title: '飛車先の歩を突く',
        body: ['２六に歩を突きます。相掛かりは、角ではなく飛車の筋から始めるのが特徴です。'],
        highlights: tacticMarks(
          [cell('２六', '先手の歩'), '２六の先手の歩'],
          [cell('２八', '先手の飛'), '２八の先手の飛']
        ),
        alt: '飛車先の歩を突くの局面。２六に先手の歩、２八に先手の飛'
      },
      {
        id: 'aigakari-02',
        ply: 2,
        title: '後手も飛車先を突く',
        body: ['後手も８四に歩を突きます。お互いが飛車の前を進める形です。'],
        highlights: tacticMarks(
          [cell('８四', '後手の歩'), '８四の後手の歩'],
          [cell('８二', '後手の飛'), '８二の後手の飛']
        ),
        alt: '後手も飛車先を突くの局面。８四に後手の歩、８二に後手の飛'
      },
      {
        id: 'aigakari-03',
        ply: 3,
        title: '歩をもう一つ進める',
        body: ['２五まで歩を進めます。相手の歩に近づいて、取り合いに向かいます。'],
        highlights: tacticMarks([cell('２五', '先手の歩'), '２五の先手の歩']),
        alt: '歩をもう一つ進めるの局面。２五に先手の歩'
      },
      {
        id: 'aigakari-04',
        ply: 4,
        title: '後手も歩を進める',
        body: ['後手も８五まで進めます。お互いの歩が同じように伸びました。'],
        highlights: tacticMarks([cell('８五', '後手の歩'), '８五の後手の歩']),
        alt: '後手も歩を進めるの局面。８五に後手の歩'
      },
      {
        id: 'aigakari-05',
        ply: 5,
        title: '金を７八に寄せる',
        body: ['金を７八に寄せて、飛車の動きに備えます。'],
        highlights: tacticMarks([cell('７八', '先手の金'), '７八の先手の金']),
        alt: '金を７八に寄せるの局面。７八に先手の金'
      },
      {
        id: 'aigakari-06',
        ply: 7,
        title: '歩を突き出す',
        body: ['２四に歩を突き出して、歩の交換を仕掛けます。'],
        highlights: tacticMarks(
          [cell('２四', '先手の歩'), '２四の先手の歩'],
          [cell('２三', '後手の歩'), '２三の後手の歩']
        ),
        alt: '歩を突き出すの局面。２四に先手の歩、２三に後手の歩'
      },
      {
        id: 'aigakari-07',
        ply: 8,
        title: '歩を取られる',
        body: ['後手は歩で取ります。後手の持ち駒に歩が一枚加わりました。'],
        highlights: tacticMarks(
          [cell('２四', '後手の歩'), '２四の後手の歩'],
          [hand('後手', '歩'), '後手の持ち駒の歩']
        ),
        alt: '歩を取られるの局面。２四に後手の歩、後手の持ち駒に歩'
      },
      {
        id: 'aigakari-08',
        ply: 9,
        title: '飛車で取り返す',
        body: ['飛車で２四の歩を取り返します。飛車が前に出てきました。'],
        highlights: tacticMarks(
          [cell('２四', '先手の飛'), '２四の先手の飛'],
          [hand('先手', '歩'), '先手の持ち駒の歩']
        ),
        alt: '飛車で取り返すの局面。２四に先手の飛、先手の持ち駒に歩'
      },
      {
        id: 'aigakari-09',
        ply: 10,
        title: '歩を打たれる',
        body: [
          '後手は２三に歩を打って、飛車を追います。持ち駒は、こうして相手を動かすのにも使えます。'
        ],
        highlights: tacticMarks(
          [cell('２三', '後手の歩'), '２三の後手の歩'],
          [cell('２四', '先手の飛'), '２四の先手の飛']
        ),
        alt: '歩を打たれるの局面。２三に後手の歩、２四に先手の飛'
      },
      {
        id: 'aigakari-10',
        ply: 11,
        title: '飛車を引く',
        body: ['飛車を２八に引いて、安全な場所に戻します。'],
        highlights: tacticMarks([cell('２八', '先手の飛'), '２八の先手の飛']),
        alt: '飛車を引くの局面。２八に先手の飛'
      },
      {
        id: 'aigakari-11',
        ply: 14,
        title: '後手の飛車が出る',
        body: ['後手は飛車を８六に出して歩を取りました。８八の角を狙っています。'],
        highlights: tacticMarks(
          [cell('８六', '後手の飛'), '８六の後手の飛'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '後手の飛車が出るの局面。８六に後手の飛、８八に先手の角'
      },
      {
        id: 'aigakari-12',
        ply: 15,
        title: '歩を打って受ける',
        body: ['８七に歩を打って、飛車の攻めを受け止めます。'],
        highlights: tacticMarks(
          [cell('８七', '先手の歩'), '８七の先手の歩'],
          [cell('８六', '後手の飛'), '８六の後手の飛']
        ),
        alt: '歩を打って受けるの局面。８七に先手の歩、８六に後手の飛'
      },
      {
        id: 'aigakari-13',
        ply: 16,
        title: '飛車を引く',
        body: ['後手も飛車を８四に引きます。ここから、お互いが駒組みを進めます。'],
        highlights: tacticMarks([cell('８四', '後手の飛'), '８四の後手の飛']),
        alt: '飛車を引くの局面。８四に後手の飛'
      }
    ]
  },
  {
    id: 'yokofudori',
    title: '横歩取り',
    summary: '飛車で、相手の３四の歩を横から取る居飛車の戦法です。',
    scenes: [
      {
        id: 'yokofudori-01',
        ply: 1,
        title: '角の道を開く',
        body: ['７六に歩を突いて、角の道を開きます。'],
        highlights: tacticMarks(
          [cell('７六', '先手の歩'), '７六の先手の歩'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '角の道を開くの局面。７六に先手の歩、８八に先手の角'
      },
      {
        id: 'yokofudori-02',
        ply: 2,
        title: '後手も角の道を開く',
        body: ['後手が３四に歩を突きます。この歩が、あとで飛車に横から取られる目標になります。'],
        highlights: tacticMarks(
          [cell('３四', '後手の歩'), '３四の後手の歩'],
          [cell('２二', '後手の角'), '２二の後手の角']
        ),
        alt: '後手も角の道を開くの局面。３四に後手の歩、２二に後手の角'
      },
      {
        id: 'yokofudori-03',
        ply: 3,
        title: '飛車先の歩を突く',
        body: ['飛車の前の歩を２六に突きます。ここから飛車を使う準備です。'],
        highlights: tacticMarks([cell('２六', '先手の歩'), '２六の先手の歩']),
        alt: '飛車先の歩を突くの局面。２六に先手の歩'
      },
      {
        id: 'yokofudori-04',
        ply: 5,
        title: '歩をもう一つ進める',
        body: ['２五まで歩を進めます。次に２四へ突き出す狙いです。'],
        highlights: tacticMarks([cell('２五', '先手の歩'), '２五の先手の歩']),
        alt: '歩をもう一つ進めるの局面。２五に先手の歩'
      },
      {
        id: 'yokofudori-05',
        ply: 7,
        title: '金を７八に寄せる',
        body: ['金を７八に寄せて、これから始まる戦いに備えます。'],
        highlights: tacticMarks([cell('７八', '先手の金'), '７八の先手の金']),
        alt: '金を７八に寄せるの局面。７八に先手の金'
      },
      {
        id: 'yokofudori-06',
        ply: 9,
        title: '歩を突き出す',
        body: ['２四に歩を突き出して、歩の交換を始めます。'],
        highlights: tacticMarks(
          [cell('２四', '先手の歩'), '２四の先手の歩'],
          [cell('２三', '後手の歩'), '２三の後手の歩']
        ),
        alt: '歩を突き出すの局面。２四に先手の歩、２三に後手の歩'
      },
      {
        id: 'yokofudori-07',
        ply: 11,
        title: '飛車で歩を取る',
        body: ['後手が歩を取ったので、飛車で取り返します。飛車が２四まで出ました。'],
        highlights: tacticMarks([cell('２四', '先手の飛'), '２四の先手の飛']),
        alt: '飛車で歩を取るの局面。２四に先手の飛'
      },
      {
        id: 'yokofudori-08',
        ply: 12,
        title: '歩を打たれる',
        body: ['後手は２三に歩を打って、飛車を追います。'],
        highlights: tacticMarks(
          [cell('２三', '後手の歩'), '２三の後手の歩'],
          [cell('２四', '先手の飛'), '２四の先手の飛']
        ),
        alt: '歩を打たれるの局面。２三に後手の歩、２四に先手の飛'
      },
      {
        id: 'yokofudori-09',
        ply: 13,
        title: '横歩を取る',
        body: ['飛車を横に動かして、３四の歩を取ります。これが「横歩取り」の名前の由来です。'],
        highlights: tacticMarks(
          [cell('３四', '先手の飛'), '３四の先手の飛'],
          [hand('先手', '歩'), '先手の持ち駒の歩']
        ),
        alt: '横歩を取るの局面。３四に先手の飛、先手の持ち駒に歩'
      },
      {
        id: 'yokofudori-10',
        ply: 14,
        title: '角を成り込む',
        body: ['後手は角で、先手の角を取って成ります。お互いの角が盤から消えます。'],
        highlights: tacticMarks([cell('８八', '後手の馬'), '８八の後手の馬']),
        alt: '角を成り込むの局面。８八に後手の馬'
      },
      {
        id: 'yokofudori-11',
        ply: 15,
        title: '銀で取り返す',
        body: ['銀で馬を取り返して、先手も持ち駒に角が入ります。お互いが角を持つ形です。'],
        highlights: tacticMarks(
          [cell('８八', '先手の銀'), '８八の先手の銀'],
          [hand('先手', '角'), '先手の持ち駒の角'],
          [hand('後手', '角'), '後手の持ち駒の角']
        ),
        alt: '銀で取り返すの局面。８八に先手の銀、先手の持ち駒に角、後手の持ち駒に角'
      },
      {
        id: 'yokofudori-12',
        ply: 16,
        title: '後手が銀を上げる',
        body: ['後手は銀を２二に上げて、玉を守ります。'],
        highlights: tacticMarks(
          [cell('２二', '後手の銀'), '２二の後手の銀'],
          [cell('３四', '先手の飛'), '３四の先手の飛']
        ),
        alt: '後手が銀を上げるの局面。２二に後手の銀、３四に先手の飛'
      },
      {
        id: 'yokofudori-13',
        ply: 17,
        title: '飛車を下げる',
        body: ['先手は飛車を３六に下げて、安全な場所に移します。'],
        highlights: tacticMarks([cell('３六', '先手の飛'), '３六の先手の飛']),
        alt: '飛車を下げるの局面。３六に先手の飛'
      }
    ]
  },
  {
    id: 'shikenbisha',
    title: '四間飛車（美濃囲い）',
    summary: '飛車を６筋に動かして戦う、振り飛車の代表的な戦法です。',
    scenes: [
      {
        id: 'shikenbisha-01',
        ply: 1,
        title: '角の道を開く',
        body: ['７六に歩を突いて、角の道を開きます。'],
        highlights: tacticMarks(
          [cell('７六', '先手の歩'), '７六の先手の歩'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '角の道を開くの局面。７六に先手の歩、８八に先手の角'
      },
      {
        id: 'shikenbisha-02',
        ply: 3,
        title: '６六に歩を突く',
        body: ['６六に歩を突いて、角の道を止めます。飛車を振る前の準備です。'],
        highlights: tacticMarks([cell('６六', '先手の歩'), '６六の先手の歩']),
        alt: '６六に歩を突くの局面。６六に先手の歩'
      },
      {
        id: 'shikenbisha-03',
        ply: 5,
        title: '飛車を６八に振る',
        body: ['飛車を２八から６八へ動かします。これが四間飛車です。'],
        highlights: tacticMarks([cell('６八', '先手の飛'), '６八の先手の飛']),
        alt: '飛車を６八に振るの局面。６八に先手の飛'
      },
      {
        id: 'shikenbisha-04',
        ply: 7,
        title: '玉を４八へ',
        body: ['玉を右へ動かし始めます。美濃囲いの最初の一歩です。'],
        highlights: tacticMarks([cell('４八', '先手の王'), '４八の先手の王']),
        alt: '玉を４八への局面。４八に先手の王'
      },
      {
        id: 'shikenbisha-05',
        ply: 9,
        title: '玉を３八へ',
        body: ['玉をもう一つ右へ寄せます。'],
        highlights: tacticMarks([cell('３八', '先手の王'), '３八の先手の王']),
        alt: '玉を３八への局面。３八に先手の王'
      },
      {
        id: 'shikenbisha-06',
        ply: 11,
        title: '玉を２八に入れる',
        body: ['玉が２八に入りました。端に近く、守りの固い場所です。'],
        highlights: tacticMarks([cell('２八', '先手の王'), '２八の先手の王']),
        alt: '玉を２八に入れるの局面。２八に先手の王'
      },
      {
        id: 'shikenbisha-07',
        ply: 13,
        title: '銀を３八に上げる',
        body: ['銀を３八に上げて、玉のすぐ隣で守ります。'],
        highlights: tacticMarks(
          [cell('３八', '先手の銀'), '３八の先手の銀'],
          [cell('２八', '先手の王'), '２八の先手の王']
        ),
        alt: '銀を３八に上げるの局面。３八に先手の銀、２八に先手の王'
      },
      {
        id: 'shikenbisha-08',
        ply: 15,
        title: '美濃囲いの完成',
        body: ['金を５八に寄せました。玉・銀・金・金の形が整い、これが美濃囲いです。'],
        highlights: tacticMarks(
          [cell('２八', '先手の王'), '２八の先手の王'],
          [cell('３八', '先手の銀'), '３八の先手の銀'],
          [cell('５八', '先手の金'), '５八の先手の金'],
          [cell('４九', '先手の金'), '４九の先手の金']
        ),
        alt: '美濃囲いの完成の局面。２八に先手の王、３八に先手の銀、５八に先手の金、４九に先手の金'
      },
      {
        id: 'shikenbisha-09',
        ply: 17,
        title: '４六に歩を突く',
        body: ['４六に歩を突いて、左側から攻める準備をします。'],
        highlights: tacticMarks([cell('４六', '先手の歩'), '４六の先手の歩']),
        alt: '４六に歩を突くの局面。４六に先手の歩'
      },
      {
        id: 'shikenbisha-10',
        ply: 19,
        title: '３六に歩を突く',
        body: ['３六にも歩を突いて、攻めの形を作ります。'],
        highlights: tacticMarks([cell('３六', '先手の歩'), '３六の先手の歩']),
        alt: '３六に歩を突くの局面。３六に先手の歩'
      },
      {
        id: 'shikenbisha-11',
        ply: 21,
        title: '五筋の歩を突く',
        body: ['５六に歩を突いて、中央を広げます。'],
        highlights: tacticMarks([cell('５六', '先手の歩'), '５六の先手の歩']),
        alt: '五筋の歩を突くの局面。５六に先手の歩'
      },
      {
        id: 'shikenbisha-12',
        ply: 23,
        title: '端の歩を突く',
        body: ['１六に端の歩を突きます。玉の逃げ場所を作る意味もあります。'],
        highlights: tacticMarks([cell('１六', '先手の歩'), '１六の先手の歩']),
        alt: '端の歩を突くの局面。１六に先手の歩'
      },
      {
        id: 'shikenbisha-13',
        ply: 24,
        title: '後手も攻めの形に',
        body: ['後手も桂を７三に跳ねて、攻めの準備を進めます。'],
        highlights: tacticMarks([cell('７三', '後手の桂'), '７三の後手の桂']),
        alt: '後手も攻めの形にの局面。７三に後手の桂'
      }
    ]
  },
  {
    id: 'sangenbisha',
    title: '三間飛車（石田流）',
    summary: '飛車を７筋に動かす振り飛車です。',
    scenes: [
      {
        id: 'sangenbisha-01',
        ply: 1,
        title: '角の道を開く',
        body: ['７六に歩を突いて、角の道を開きます。'],
        highlights: tacticMarks(
          [cell('７六', '先手の歩'), '７六の先手の歩'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '角の道を開くの局面。７六に先手の歩、８八に先手の角'
      },
      {
        id: 'sangenbisha-02',
        ply: 3,
        title: '７五に歩を突く',
        body: ['７五まで歩を進めます。これが石田流の目印の歩です。'],
        highlights: tacticMarks([cell('７五', '先手の歩'), '７五の先手の歩']),
        alt: '７五に歩を突くの局面。７五に先手の歩'
      },
      {
        id: 'sangenbisha-03',
        ply: 5,
        title: '６六に歩を突く',
        body: ['６六に歩を突いて、角の道を止めます。'],
        highlights: tacticMarks([cell('６六', '先手の歩'), '６六の先手の歩']),
        alt: '６六に歩を突くの局面。６六に先手の歩'
      },
      {
        id: 'sangenbisha-04',
        ply: 7,
        title: '飛車を７八に振る',
        body: ['飛車を２八から７八へ動かします。これが三間飛車です。'],
        highlights: tacticMarks([cell('７八', '先手の飛'), '７八の先手の飛']),
        alt: '飛車を７八に振るの局面。７八に先手の飛'
      },
      {
        id: 'sangenbisha-05',
        ply: 9,
        title: '銀を６八に上げる',
        body: ['銀を６八に上げて、飛車の動きを助けます。'],
        highlights: tacticMarks([cell('６八', '先手の銀'), '６八の先手の銀']),
        alt: '銀を６八に上げるの局面。６八に先手の銀'
      },
      {
        id: 'sangenbisha-06',
        ply: 11,
        title: '銀を６七へ',
        body: ['銀を６七に進めます。７六に出る飛車の斜め後ろを支えます。'],
        highlights: tacticMarks(
          [cell('６七', '先手の銀'), '６七の先手の銀'],
          [cell('６六', '先手の歩'), '６六の先手の歩']
        ),
        alt: '銀を６七への局面。６七に先手の銀、６六に先手の歩'
      },
      {
        id: 'sangenbisha-07',
        ply: 13,
        title: '飛車を７六に出す（石田流）',
        body: ['飛車を７六に出して、７五の歩の後ろに置きます。歩と飛車が縦に並ぶ石田流の形です。'],
        highlights: tacticMarks(
          [cell('７六', '先手の飛'), '７六の先手の飛'],
          [cell('７五', '先手の歩'), '７五の先手の歩']
        ),
        alt: '飛車を７六に出す（石田流）の局面。７六に先手の飛、７五に先手の歩'
      },
      {
        id: 'sangenbisha-08',
        ply: 15,
        title: '玉を４八へ',
        body: ['玉を右へ動かして、囲いを作り始めます。'],
        highlights: tacticMarks([cell('４八', '先手の王'), '４八の先手の王']),
        alt: '玉を４八への局面。４八に先手の王'
      },
      {
        id: 'sangenbisha-09',
        ply: 17,
        title: '玉を３八へ',
        body: ['玉をもう一つ右へ寄せます。'],
        highlights: tacticMarks([cell('３八', '先手の王'), '３八の先手の王']),
        alt: '玉を３八への局面。３八に先手の王'
      },
      {
        id: 'sangenbisha-10',
        ply: 19,
        title: '玉を２八に入れる',
        body: ['玉が２八に入りました。'],
        highlights: tacticMarks([cell('２八', '先手の王'), '２八の先手の王']),
        alt: '玉を２八に入れるの局面。２八に先手の王'
      },
      {
        id: 'sangenbisha-11',
        ply: 21,
        title: '銀を３八に上げる',
        body: ['銀を３八に上げて、玉を守ります。'],
        highlights: tacticMarks(
          [cell('３八', '先手の銀'), '３八の先手の銀'],
          [cell('２八', '先手の王'), '２八の先手の王']
        ),
        alt: '銀を３八に上げるの局面。３八に先手の銀、２八に先手の王'
      },
      {
        id: 'sangenbisha-12',
        ply: 23,
        title: '美濃囲いと石田流の完成',
        body: ['金を５八に寄せて美濃囲いが整いました。７六の飛車で攻める準備もできています。'],
        highlights: tacticMarks(
          [cell('７六', '先手の飛'), '７六の先手の飛'],
          [cell('２八', '先手の王'), '２八の先手の王'],
          [cell('５八', '先手の金'), '５八の先手の金']
        ),
        alt: '美濃囲いと石田流の完成の局面。７六に先手の飛、２八に先手の王、５八に先手の金'
      }
    ]
  },
  {
    id: 'gokigen-nakabisha',
    title: 'ゴキゲン中飛車',
    summary: '飛車を盤の真ん中、５筋に動かして戦う振り飛車です。',
    scenes: [
      {
        id: 'gokigen-nakabisha-01',
        ply: 1,
        title: '角の道を開く',
        body: ['７六に歩を突いて、角の道を開きます。'],
        highlights: tacticMarks(
          [cell('７六', '先手の歩'), '７六の先手の歩'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '角の道を開くの局面。７六に先手の歩、８八に先手の角'
      },
      {
        id: 'gokigen-nakabisha-02',
        ply: 3,
        title: '５六に歩を突く',
        body: ['５六に歩を突いて、中央に進みます。'],
        highlights: tacticMarks([cell('５六', '先手の歩'), '５六の先手の歩']),
        alt: '５六に歩を突くの局面。５六に先手の歩'
      },
      {
        id: 'gokigen-nakabisha-03',
        ply: 5,
        title: '５五に歩を突く',
        body: ['さらに５五まで進めます。この歩が中飛車の攻めの先頭になります。'],
        highlights: tacticMarks([cell('５五', '先手の歩'), '５五の先手の歩']),
        alt: '５五に歩を突くの局面。５五に先手の歩'
      },
      {
        id: 'gokigen-nakabisha-04',
        ply: 7,
        title: '飛車を５八に振る',
        body: ['飛車を２八から５八へ動かします。これが中飛車です。'],
        highlights: tacticMarks(
          [cell('５八', '先手の飛'), '５八の先手の飛'],
          [cell('５五', '先手の歩'), '５五の先手の歩']
        ),
        alt: '飛車を５八に振るの局面。５八に先手の飛、５五に先手の歩'
      },
      {
        id: 'gokigen-nakabisha-05',
        ply: 9,
        title: '玉を４八へ',
        body: ['玉を右へ動かして、囲いを作り始めます。'],
        highlights: tacticMarks([cell('４八', '先手の王'), '４八の先手の王']),
        alt: '玉を４八への局面。４八に先手の王'
      },
      {
        id: 'gokigen-nakabisha-06',
        ply: 11,
        title: '玉を３八へ',
        body: ['玉をもう一つ右へ寄せます。'],
        highlights: tacticMarks([cell('３八', '先手の王'), '３八の先手の王']),
        alt: '玉を３八への局面。３八に先手の王'
      },
      {
        id: 'gokigen-nakabisha-07',
        ply: 13,
        title: '玉を２八に入れる',
        body: ['玉が２八に入りました。'],
        highlights: tacticMarks([cell('２八', '先手の王'), '２八の先手の王']),
        alt: '玉を２八に入れるの局面。２八に先手の王'
      },
      {
        id: 'gokigen-nakabisha-08',
        ply: 15,
        title: '銀を３八に上げる',
        body: ['銀を３八に上げて、玉の隣を守ります。金は４九と６九に残ります。'],
        highlights: tacticMarks(
          [cell('３八', '先手の銀'), '３八の先手の銀'],
          [cell('４九', '先手の金'), '４九の先手の金'],
          [cell('６九', '先手の金'), '６九の先手の金']
        ),
        alt: '銀を３八に上げるの局面。３八に先手の銀、４九に先手の金、６九に先手の金'
      },
      {
        id: 'gokigen-nakabisha-09',
        ply: 17,
        title: '４六に歩を突く',
        body: ['４六に歩を突いて、中央の攻めを助けます。'],
        highlights: tacticMarks([cell('４六', '先手の歩'), '４六の先手の歩']),
        alt: '４六に歩を突くの局面。４六に先手の歩'
      },
      {
        id: 'gokigen-nakabisha-10',
        ply: 19,
        title: '３六に歩を突く',
        body: ['３六にも歩を突いて、左側にも攻めの形を作ります。'],
        highlights: tacticMarks([cell('３六', '先手の歩'), '３六の先手の歩']),
        alt: '３六に歩を突くの局面。３六に先手の歩'
      },
      {
        id: 'gokigen-nakabisha-11',
        ply: 21,
        title: '６六に歩を突く',
        body: ['６六に歩を突いて、角の道をふさぎます。'],
        highlights: tacticMarks([cell('６六', '先手の歩'), '６六の先手の歩']),
        alt: '６六に歩を突くの局面。６六に先手の歩'
      },
      {
        id: 'gokigen-nakabisha-12',
        ply: 22,
        title: '後手の動き',
        body: [
          '後手も７四に歩を突いて、攻める形を作ります。これで、お互いが仕掛けを狙う局面になります。'
        ],
        highlights: tacticMarks([cell('７四', '後手の歩'), '７四の後手の歩']),
        alt: '後手の動きの局面。７四に後手の歩'
      }
    ]
  },
  {
    id: 'mukaibisha',
    title: '向かい飛車',
    summary: '飛車を８筋に動かして、相手の飛車と向かい合わせる振り飛車です。',
    scenes: [
      {
        id: 'mukaibisha-01',
        ply: 1,
        title: '角の道を開く',
        body: ['７六に歩を突いて、角の道を開きます。'],
        highlights: tacticMarks(
          [cell('７六', '先手の歩'), '７六の先手の歩'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '角の道を開くの局面。７六に先手の歩、８八に先手の角'
      },
      {
        id: 'mukaibisha-02',
        ply: 3,
        title: '６六に歩を突く',
        body: ['６六に歩を突いて、角の道を止めます。次は角を動かす準備です。'],
        highlights: tacticMarks([cell('６六', '先手の歩'), '６六の先手の歩']),
        alt: '６六に歩を突くの局面。６六に先手の歩'
      },
      {
        id: 'mukaibisha-03',
        ply: 5,
        title: '角を７七に上げる',
        body: ['角を７七に上げて、８八の場所を空けます。飛車がそこに入るためです。'],
        highlights: tacticMarks([cell('７七', '先手の角'), '７七の先手の角']),
        alt: '角を７七に上げるの局面。７七に先手の角'
      },
      {
        id: 'mukaibisha-04',
        ply: 7,
        title: '飛車を８八に振る',
        body: ['飛車を２八から８八へ動かします。これが向かい飛車です。'],
        highlights: tacticMarks(
          [cell('８八', '先手の飛'), '８八の先手の飛'],
          [cell('７七', '先手の角'), '７七の先手の角']
        ),
        alt: '飛車を８八に振るの局面。８八に先手の飛、７七に先手の角'
      },
      {
        id: 'mukaibisha-05',
        ply: 9,
        title: '玉を４八へ',
        body: ['玉を右へ動かして、囲いを作り始めます。'],
        highlights: tacticMarks([cell('４八', '先手の王'), '４八の先手の王']),
        alt: '玉を４八への局面。４八に先手の王'
      },
      {
        id: 'mukaibisha-06',
        ply: 11,
        title: '玉を３八へ',
        body: ['玉をもう一つ右へ寄せます。'],
        highlights: tacticMarks([cell('３八', '先手の王'), '３八の先手の王']),
        alt: '玉を３八への局面。３八に先手の王'
      },
      {
        id: 'mukaibisha-07',
        ply: 13,
        title: '玉を２八に入れる',
        body: ['玉が２八に入りました。'],
        highlights: tacticMarks([cell('２八', '先手の王'), '２八の先手の王']),
        alt: '玉を２八に入れるの局面。２八に先手の王'
      },
      {
        id: 'mukaibisha-08',
        ply: 15,
        title: '銀を３八に上げる',
        body: ['銀を３八に上げて、玉の隣を守ります。'],
        highlights: tacticMarks(
          [cell('３八', '先手の銀'), '３八の先手の銀'],
          [cell('２八', '先手の王'), '２八の先手の王']
        ),
        alt: '銀を３八に上げるの局面。３八に先手の銀、２八に先手の王'
      },
      {
        id: 'mukaibisha-09',
        ply: 17,
        title: '美濃囲いの完成',
        body: ['金を５八に寄せて、美濃囲いが整いました。玉・銀・金・金がそろっています。'],
        highlights: tacticMarks(
          [cell('２八', '先手の王'), '２八の先手の王'],
          [cell('３八', '先手の銀'), '３八の先手の銀'],
          [cell('５八', '先手の金'), '５八の先手の金']
        ),
        alt: '美濃囲いの完成の局面。２八に先手の王、３八に先手の銀、５八に先手の金'
      },
      {
        id: 'mukaibisha-10',
        ply: 19,
        title: '銀を７八に上げる',
        body: ['銀を７八に上げて、７七の角と８八の飛車を守ります。'],
        highlights: tacticMarks(
          [cell('７八', '先手の銀'), '７八の先手の銀'],
          [cell('７七', '先手の角'), '７七の先手の角'],
          [cell('８八', '先手の飛'), '８八の先手の飛']
        ),
        alt: '銀を７八に上げるの局面。７八に先手の銀、７七に先手の角、８八に先手の飛'
      },
      {
        id: 'mukaibisha-11',
        ply: 21,
        title: '４六に歩を突く',
        body: ['４六に歩を突いて、左側からの攻めを準備します。'],
        highlights: tacticMarks([cell('４六', '先手の歩'), '４六の先手の歩']),
        alt: '４六に歩を突くの局面。４六に先手の歩'
      },
      {
        id: 'mukaibisha-12',
        ply: 23,
        title: '３六に歩を突く',
        body: ['３六にも歩を突いて、攻めの形を作ります。'],
        highlights: tacticMarks([cell('３六', '先手の歩'), '３六の先手の歩']),
        alt: '３六に歩を突くの局面。３六に先手の歩'
      }
    ]
  },
  {
    id: 'ibisha-anaguma',
    title: '居飛車穴熊（対振り飛車）',
    summary: '居飛車の側が、玉を９九の隅に入れて固める戦法です。',
    scenes: [
      {
        id: 'ibisha-anaguma-01',
        ply: 1,
        title: '角の道を開く',
        body: ['７六に歩を突いて、角の道を開きます。'],
        highlights: tacticMarks(
          [cell('７六', '先手の歩'), '７六の先手の歩'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '角の道を開くの局面。７六に先手の歩、８八に先手の角'
      },
      {
        id: 'ibisha-anaguma-02',
        ply: 3,
        title: '角を７七に上げる',
        body: ['角を７七に上げます。このあと玉が８八を通れるように、場所を空けます。'],
        highlights: tacticMarks([cell('７七', '先手の角'), '７七の先手の角']),
        alt: '角を７七に上げるの局面。７七に先手の角'
      },
      {
        id: 'ibisha-anaguma-03',
        ply: 4,
        title: '後手が飛車を振る',
        body: ['後手は飛車を４二に振りました（四間飛車）。先手は居飛車のまま、穴熊に組みます。'],
        highlights: tacticMarks([cell('４二', '後手の飛'), '４二の後手の飛']),
        alt: '後手が飛車を振るの局面。４二に後手の飛'
      },
      {
        id: 'ibisha-anaguma-04',
        ply: 5,
        title: '香を９八に上げる',
        body: ['香を９八に上げます。玉が９九に入るための場所を作ります。'],
        highlights: tacticMarks([cell('９八', '先手の香'), '９八の先手の香']),
        alt: '香を９八に上げるの局面。９八に先手の香'
      },
      {
        id: 'ibisha-anaguma-05',
        ply: 7,
        title: '玉を６八へ',
        body: ['玉を左へ動かし始めます。穴熊は、玉が隅まで長い道のりを歩きます。'],
        highlights: tacticMarks([cell('６八', '先手の王'), '６八の先手の王']),
        alt: '玉を６八への局面。６八に先手の王'
      },
      {
        id: 'ibisha-anaguma-06',
        ply: 9,
        title: '玉を７八へ',
        body: ['玉をもう一つ左へ進めます。'],
        highlights: tacticMarks([cell('７八', '先手の王'), '７八の先手の王']),
        alt: '玉を７八への局面。７八に先手の王'
      },
      {
        id: 'ibisha-anaguma-07',
        ply: 11,
        title: '玉を８八へ',
        body: ['玉が８八に来ました。隅まであと一歩です。'],
        highlights: tacticMarks([cell('８八', '先手の王'), '８八の先手の王']),
        alt: '玉を８八への局面。８八に先手の王'
      },
      {
        id: 'ibisha-anaguma-08',
        ply: 13,
        title: '玉を９九に入れる',
        body: ['玉が９九の隅に入りました。香と桂が玉のそばにいます。'],
        highlights: tacticMarks(
          [cell('９九', '先手の王'), '９九の先手の王'],
          [cell('９八', '先手の香'), '９八の先手の香'],
          [cell('８九', '先手の桂'), '８九の先手の桂']
        ),
        alt: '玉を９九に入れるの局面。９九に先手の王、９八に先手の香、８九に先手の桂'
      },
      {
        id: 'ibisha-anaguma-09',
        ply: 14,
        title: '後手は美濃囲い',
        body: ['後手は玉を８二に入れ、銀を７二、金を５二に置いて、美濃囲いを作っています。'],
        highlights: tacticMarks(
          [cell('８二', '後手の王'), '８二の後手の王'],
          [cell('７二', '後手の銀'), '７二の後手の銀'],
          [cell('５二', '後手の金'), '５二の後手の金']
        ),
        alt: '後手は美濃囲いの局面。８二に後手の王、７二に後手の銀、５二に後手の金'
      },
      {
        id: 'ibisha-anaguma-10',
        ply: 15,
        title: '銀を８八に上げる',
        body: ['銀を８八に上げて、玉の前をふさぎます。これで穴熊の形になってきました。'],
        highlights: tacticMarks(
          [cell('８八', '先手の銀'), '８八の先手の銀'],
          [cell('９九', '先手の王'), '９九の先手の王']
        ),
        alt: '銀を８八に上げるの局面。８八に先手の銀、９九に先手の王'
      },
      {
        id: 'ibisha-anaguma-11',
        ply: 17,
        title: '金を７八に寄せる',
        body: ['金を７八に寄せて、さらに固めます。'],
        highlights: tacticMarks(
          [cell('７八', '先手の金'), '７八の先手の金'],
          [cell('８八', '先手の銀'), '８八の先手の銀']
        ),
        alt: '金を７八に寄せるの局面。７八に先手の金、８八に先手の銀'
      },
      {
        id: 'ibisha-anaguma-12',
        ply: 19,
        title: '穴熊の完成',
        body: [
          'もう一枚の金を５八に置いて、穴熊が完成しました。玉は９九、銀は８八、金は７八にいます。'
        ],
        highlights: tacticMarks(
          [cell('５八', '先手の金'), '５八の先手の金'],
          [cell('９九', '先手の王'), '９九の先手の王'],
          [cell('８八', '先手の銀'), '８八の先手の銀'],
          [cell('７八', '先手の金'), '７八の先手の金']
        ),
        alt: '穴熊の完成の局面。５八に先手の金、９九に先手の王、８八に先手の銀、７八に先手の金'
      }
    ]
  }
]
