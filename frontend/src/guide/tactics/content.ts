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
  },
  {
    id: 'gangi',
    title: '雁木',
    summary: '銀を６七と４七に並べて玉の上を守り、その銀を前に出して攻める居飛車の戦法です。',
    scenes: [
      {
        id: 'gangi-01',
        ply: 1,
        title: '角の道を開く',
        body: ['７六に歩を突いて、角の通り道を開きます。まずは居飛車の基本の一手です。'],
        highlights: tacticMarks(
          [cell('７六', '先手の歩'), '７六の先手の歩'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '角の道を開くの局面。７六に先手の歩、８八に先手の角'
      },
      {
        id: 'gangi-02',
        ply: 3,
        title: '６六に歩を突く',
        body: ['６六に歩を進めます。この歩が動くと、あとで銀が６七に入れるようになります。'],
        highlights: tacticMarks([cell('６六', '先手の歩'), '６六の先手の歩']),
        alt: '６六に歩を突くの局面。６六に先手の歩'
      },
      {
        id: 'gangi-03',
        ply: 5,
        title: '銀を６八に上げる',
        body: ['左の銀を６八に動かします。雁木では、この銀を前に進めて囲いの要にします。'],
        highlights: tacticMarks([cell('６八', '先手の銀'), '６八の先手の銀']),
        alt: '銀を６八に上げるの局面。６八に先手の銀'
      },
      {
        id: 'gangi-04',
        ply: 7,
        title: '銀を６七に進める',
        body: ['銀が６七に入りました。６六の歩を後ろから支える、雁木囲いの第一歩です。'],
        highlights: tacticMarks(
          [cell('６七', '先手の銀'), '６七の先手の銀'],
          [cell('６六', '先手の歩'), '６六の先手の歩']
        ),
        alt: '銀を６七に進めるの局面。６七に先手の銀、６六に先手の歩'
      },
      {
        id: 'gangi-05',
        ply: 9,
        title: '金を７八に寄せる',
        body: ['金を７八に動かして、銀を斜め後ろから守ります。囲いが少しずつ形になります。'],
        highlights: tacticMarks(
          [cell('７八', '先手の金'), '７八の先手の金'],
          [cell('６七', '先手の銀'), '６七の先手の銀']
        ),
        alt: '金を７八に寄せるの局面。７八に先手の金、６七に先手の銀'
      },
      {
        id: 'gangi-06',
        ply: 11,
        title: '４六に歩を突く',
        body: ['４六に歩を進めます。もう一枚の銀が前に出るための道を作ります。'],
        highlights: tacticMarks([cell('４六', '先手の歩'), '４六の先手の歩']),
        alt: '４六に歩を突くの局面。４六に先手の歩'
      },
      {
        id: 'gangi-07',
        ply: 13,
        title: '右の銀を上げる',
        body: ['右の銀を４八に動かします。ここから４七へ進めて、雁木の形を完成させます。'],
        highlights: tacticMarks([cell('４八', '先手の銀'), '４八の先手の銀']),
        alt: '右の銀を上げるの局面。４八に先手の銀'
      },
      {
        id: 'gangi-08',
        ply: 15,
        title: '銀が４七に並ぶ',
        body: ['銀が４七に来て、６七の銀と並びました。この二枚の銀が雁木囲いの目印です。'],
        highlights: tacticMarks(
          [cell('４七', '先手の銀'), '４七の先手の銀'],
          [cell('６七', '先手の銀'), '６七の先手の銀']
        ),
        alt: '銀が４七に並ぶの局面。４七に先手の銀、６七に先手の銀'
      },
      {
        id: 'gangi-09',
        ply: 17,
        title: '玉を６八に動かす',
        body: ['玉を６八に寄せます。金と銀に囲まれて、攻めに出る準備が整いました。'],
        highlights: tacticMarks(
          [cell('６八', '先手の王'), '６八の先手の王'],
          [cell('７八', '先手の金'), '７八の先手の金']
        ),
        alt: '玉を６八に動かすの局面。６八に先手の王、７八に先手の金'
      },
      {
        id: 'gangi-10',
        ply: 19,
        title: '銀が５六に出る',
        body: ['６七の銀を５六に進めます。雁木は銀を前に出して、中央から攻められるのが強みです。'],
        highlights: tacticMarks([cell('５六', '先手の銀'), '５六の先手の銀']),
        alt: '銀が５六に出るの局面。５六に先手の銀'
      },
      {
        id: 'gangi-11',
        ply: 21,
        title: '歩を４五に進める',
        body: ['４六の歩を４五に進めます。後ろに４七の銀が控えていて、攻めを支えます。'],
        highlights: tacticMarks(
          [cell('４五', '先手の歩'), '４五の先手の歩'],
          [cell('４七', '先手の銀'), '４七の先手の銀']
        ),
        alt: '歩を４五に進めるの局面。４五に先手の歩、４七に先手の銀'
      },
      {
        id: 'gangi-12',
        ply: 23,
        title: '銀を４六に出す',
        body: ['４七の銀を４六に進めました。５六の銀と４五の歩が並び、攻めの形になりました。'],
        highlights: tacticMarks(
          [cell('４六', '先手の銀'), '４六の先手の銀'],
          [cell('４五', '先手の歩'), '４五の先手の歩'],
          [cell('５六', '先手の銀'), '５六の先手の銀']
        ),
        alt: '銀を４六に出すの局面。４六に先手の銀、４五に先手の歩、５六に先手の銀'
      }
    ]
  },
  {
    id: 'hayakurigin',
    title: '早繰り銀',
    summary:
      '右の銀を３七から４六へ素早く繰り出して、早い段階で相手の陣に攻めかかる居飛車の戦法です。',
    scenes: [
      {
        id: 'hayakurigin-01',
        ply: 1,
        title: '角の道を開く',
        body: ['７六に歩を突いて、角の通り道を開きます。居飛車のよくある出だしです。'],
        highlights: tacticMarks(
          [cell('７六', '先手の歩'), '７六の先手の歩'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '角の道を開くの局面。７六に先手の歩、８八に先手の角'
      },
      {
        id: 'hayakurigin-02',
        ply: 3,
        title: '金を７八に寄せる',
        body: ['金を７八に動かして、玉のそばを固めます。攻める前に少しだけ守りを作ります。'],
        highlights: tacticMarks([cell('７八', '先手の金'), '７八の先手の金']),
        alt: '金を７八に寄せるの局面。７八に先手の金'
      },
      {
        id: 'hayakurigin-03',
        ply: 5,
        title: '３六に歩を突く',
        body: ['３六に歩を進めます。この歩が動くと、右の銀が前に出る道ができます。'],
        highlights: tacticMarks([cell('３六', '先手の歩'), '３六の先手の歩']),
        alt: '３六に歩を突くの局面。３六に先手の歩'
      },
      {
        id: 'hayakurigin-04',
        ply: 7,
        title: '銀を３八に上げる',
        body: ['右の銀を３八に動かします。ここから銀を素早く前へ繰り出していきます。'],
        highlights: tacticMarks([cell('３八', '先手の銀'), '３八の先手の銀']),
        alt: '銀を３八に上げるの局面。３八に先手の銀'
      },
      {
        id: 'hayakurigin-05',
        ply: 9,
        title: '銀を３七に進める',
        body: ['銀が３七に来ました。歩の後ろに入って、次の一手で前に出る準備ができています。'],
        highlights: tacticMarks(
          [cell('３七', '先手の銀'), '３七の先手の銀'],
          [cell('３六', '先手の歩'), '３六の先手の歩']
        ),
        alt: '銀を３七に進めるの局面。３七に先手の銀、３六に先手の歩'
      },
      {
        id: 'hayakurigin-06',
        ply: 11,
        title: '銀が４六に出る',
        body: ['銀を斜めに進めて４六に出しました。この速さが「早繰り」の名前の由来です。'],
        highlights: tacticMarks([cell('４六', '先手の銀'), '４六の先手の銀']),
        alt: '銀が４六に出るの局面。４六に先手の銀'
      },
      {
        id: 'hayakurigin-07',
        ply: 12,
        title: '棒銀との違い',
        body: [
          '棒銀は銀を２筋にまっすぐ進めます。早繰り銀は銀を３七から４六へ斜めに出し、３筋から攻めます。'
        ],
        highlights: tacticMarks(
          [cell('４六', '先手の銀'), '４六の先手の銀'],
          [cell('２八', '先手の飛'), '２八の先手の飛']
        ),
        alt: '棒銀との違いの局面。４六に先手の銀、２八に先手の飛'
      },
      {
        id: 'hayakurigin-08',
        ply: 13,
        title: '歩を３五に進める',
        body: ['３六の歩を３五に進めて、相手の歩に当てます。銀がすぐ後ろで支えています。'],
        highlights: tacticMarks(
          [cell('３五', '先手の歩'), '３五の先手の歩'],
          [cell('４六', '先手の銀'), '４六の先手の銀']
        ),
        alt: '歩を３五に進めるの局面。３五に先手の歩、４六に先手の銀'
      },
      {
        id: 'hayakurigin-09',
        ply: 14,
        title: '歩を取られる',
        body: ['相手が歩を取りました。でも、取った歩のすぐ近くに４六の銀が控えています。'],
        highlights: tacticMarks(
          [cell('３五', '後手の歩'), '３五の後手の歩'],
          [cell('４六', '先手の銀'), '４六の先手の銀']
        ),
        alt: '歩を取られるの局面。３五に後手の歩、４六に先手の銀'
      },
      {
        id: 'hayakurigin-10',
        ply: 15,
        title: '銀で歩を取り返す',
        body: ['銀が斜めに進んで３五の歩を取りました。取った歩は持ち駒になります。'],
        highlights: tacticMarks(
          [cell('３五', '先手の銀'), '３五の先手の銀'],
          [hand('先手', '歩'), '先手の持ち駒の歩']
        ),
        alt: '銀で歩を取り返すの局面。３五に先手の銀、先手の持ち駒に歩'
      },
      {
        id: 'hayakurigin-11',
        ply: 16,
        title: '銀が相手の陣に近づく',
        body: ['銀が３五まで進み、相手の陣のすぐ近くに迫りました。持ち駒の歩も攻めに使えます。'],
        highlights: tacticMarks(
          [cell('３五', '先手の銀'), '３五の先手の銀'],
          [hand('先手', '歩'), '先手の持ち駒の歩']
        ),
        alt: '銀が相手の陣に近づくの局面。３五に先手の銀、先手の持ち駒に歩'
      }
    ]
  },
  {
    id: 'migishikenbisha',
    title: '右四間飛車',
    summary:
      '居飛車のまま飛車を４筋に回し、銀・桂・歩と一緒に４筋から一気に攻める、勢いのある戦法です。',
    scenes: [
      {
        id: 'migishikenbisha-01',
        ply: 1,
        title: '角の道を開く',
        body: ['７六に歩を突いて、角の道を開きます。まずは普通の居飛車と同じ出だしです。'],
        highlights: tacticMarks(
          [cell('７六', '先手の歩'), '７六の先手の歩'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '角の道を開くの局面。７六に先手の歩、８八に先手の角'
      },
      {
        id: 'migishikenbisha-02',
        ply: 3,
        title: '飛車を４八に回す',
        body: ['飛車を２八から４八へ動かします。これが右四間飛車の目印です。'],
        highlights: tacticMarks([cell('４八', '先手の飛'), '４八の先手の飛']),
        alt: '飛車を４八に回すの局面。４八に先手の飛'
      },
      {
        id: 'migishikenbisha-03',
        ply: 4,
        title: '後手は四間飛車',
        body: ['後手は飛車を６二に振りました。右四間飛車は、こうした振り飛車に対して使います。'],
        highlights: tacticMarks([cell('６二', '後手の飛'), '６二の後手の飛']),
        alt: '後手は四間飛車の局面。６二に後手の飛'
      },
      {
        id: 'migishikenbisha-04',
        ply: 5,
        title: '４六に歩を突く',
        body: ['４六に歩を突いて、飛車の通り道を前に広げます。'],
        highlights: tacticMarks(
          [cell('４六', '先手の歩'), '４六の先手の歩'],
          [cell('４八', '先手の飛'), '４八の先手の飛']
        ),
        alt: '４六に歩を突くの局面。４六に先手の歩、４八に先手の飛'
      },
      {
        id: 'migishikenbisha-05',
        ply: 7,
        title: '銀を３八に上げる',
        body: ['銀を３八に上げます。ここから４筋へ向かう準備です。'],
        highlights: tacticMarks([cell('３八', '先手の銀'), '３八の先手の銀']),
        alt: '銀を３八に上げるの局面。３八に先手の銀'
      },
      {
        id: 'migishikenbisha-06',
        ply: 9,
        title: '銀を４七に進める',
        body: ['銀を４七に進めて、飛車の前で支える形にします。'],
        highlights: tacticMarks(
          [cell('４七', '先手の銀'), '４七の先手の銀'],
          [cell('４八', '先手の飛'), '４八の先手の飛']
        ),
        alt: '銀を４七に進めるの局面。４七に先手の銀、４八に先手の飛'
      },
      {
        id: 'migishikenbisha-07',
        ply: 11,
        title: '４五に歩を突く',
        body: ['歩を４五まで進め、相手の陣へ迫ります。'],
        highlights: tacticMarks([cell('４五', '先手の歩'), '４五の先手の歩']),
        alt: '４五に歩を突くの局面。４五に先手の歩'
      },
      {
        id: 'migishikenbisha-08',
        ply: 13,
        title: '銀を４六に出す',
        body: ['銀を４六に出しました。歩・銀・飛車が４筋に縦に並び、攻めの形です。'],
        highlights: tacticMarks(
          [cell('４六', '先手の銀'), '４六の先手の銀'],
          [cell('４五', '先手の歩'), '４五の先手の歩'],
          [cell('４八', '先手の飛'), '４八の先手の飛']
        ),
        alt: '銀を４六に出すの局面。４六に先手の銀、４五に先手の歩、４八に先手の飛'
      },
      {
        id: 'migishikenbisha-09',
        ply: 15,
        title: '３六に歩を突く',
        body: ['３六に歩を突いて、桂が跳ねるための場所を空けます。'],
        highlights: tacticMarks([cell('３六', '先手の歩'), '３六の先手の歩']),
        alt: '３六に歩を突くの局面。３六に先手の歩'
      },
      {
        id: 'migishikenbisha-10',
        ply: 17,
        title: '桂を３七に跳ねる',
        body: ['桂を３七に跳ねて、攻めに加えます。これで銀と桂が４筋を狙います。'],
        highlights: tacticMarks(
          [cell('３七', '先手の桂'), '３七の先手の桂'],
          [cell('４六', '先手の銀'), '４六の先手の銀']
        ),
        alt: '桂を３七に跳ねるの局面。３七に先手の桂、４六に先手の銀'
      },
      {
        id: 'migishikenbisha-11',
        ply: 18,
        title: '４筋攻めの形',
        body: ['飛車・銀・歩・桂がそろい、４筋への攻めの形ができました。'],
        highlights: tacticMarks(
          [cell('４八', '先手の飛'), '４八の先手の飛'],
          [cell('４六', '先手の銀'), '４六の先手の銀'],
          [cell('４五', '先手の歩'), '４五の先手の歩'],
          [cell('３七', '先手の桂'), '３七の先手の桂']
        ),
        alt: '４筋攻めの形の局面。４八に先手の飛、４六に先手の銀、４五に先手の歩、３七に先手の桂'
      }
    ]
  },
  {
    id: 'funagakoi-kyusen',
    title: '舟囲い急戦',
    summary:
      '居飛車が手早い舟囲いで玉を守り、銀を斜めに繰り出して振り飛車へ早めに攻めかける戦法です。',
    scenes: [
      {
        id: 'funagakoi-kyusen-01',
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
        id: 'funagakoi-kyusen-02',
        ply: 3,
        title: '玉を６八に上げる',
        body: ['玉を５九から６八へ動かします。舟囲いは、玉を左へ寄せるところから始まります。'],
        highlights: tacticMarks([cell('６八', '先手の王'), '６八の先手の王']),
        alt: '玉を６八に上げるの局面。６八に先手の王'
      },
      {
        id: 'funagakoi-kyusen-03',
        ply: 4,
        title: '後手は四間飛車',
        body: ['後手は飛車を６二に振りました。この相手に急いで攻めるのが狙いです。'],
        highlights: tacticMarks([cell('６二', '後手の飛'), '６二の後手の飛']),
        alt: '後手は四間飛車の局面。６二に後手の飛'
      },
      {
        id: 'funagakoi-kyusen-04',
        ply: 5,
        title: '玉を７八へ',
        body: ['玉をもう一つ左の７八へ進めます。６九の金と７九の銀が、玉のすぐそばにいます。'],
        highlights: tacticMarks(
          [cell('７八', '先手の王'), '７八の先手の王'],
          [cell('６九', '先手の金'), '６九の先手の金'],
          [cell('７九', '先手の銀'), '７九の先手の銀']
        ),
        alt: '玉を７八への局面。７八に先手の王、６九に先手の金、７九に先手の銀'
      },
      {
        id: 'funagakoi-kyusen-05',
        ply: 7,
        title: '舟囲いの完成',
        body: ['右の金を５八に寄せて、舟囲いができました。手数が少なく、すぐに攻めに移れます。'],
        highlights: tacticMarks(
          [cell('７八', '先手の王'), '７八の先手の王'],
          [cell('６九', '先手の金'), '６九の先手の金'],
          [cell('５八', '先手の金'), '５八の先手の金'],
          [cell('７九', '先手の銀'), '７九の先手の銀']
        ),
        alt: '舟囲いの完成の局面。７八に先手の王、６九に先手の金、５八に先手の金、７九に先手の銀'
      },
      {
        id: 'funagakoi-kyusen-06',
        ply: 9,
        title: '２六に歩を突く',
        body: ['２六に歩を突いて、銀が通る道を作ります。'],
        highlights: tacticMarks([cell('２六', '先手の歩'), '２六の先手の歩']),
        alt: '２六に歩を突くの局面。２六に先手の歩'
      },
      {
        id: 'funagakoi-kyusen-07',
        ply: 11,
        title: '銀を３八に上げる',
        body: ['銀を３八に上げます。ここから斜めに進んでいきます。'],
        highlights: tacticMarks([cell('３八', '先手の銀'), '３八の先手の銀']),
        alt: '銀を３八に上げるの局面。３八に先手の銀'
      },
      {
        id: 'funagakoi-kyusen-08',
        ply: 13,
        title: '銀を２七に進める',
        body: ['銀を斜めに２七へ進めます。次はもう一度斜めに出ます。'],
        highlights: tacticMarks(
          [cell('２七', '先手の銀'), '２七の先手の銀'],
          [cell('２六', '先手の歩'), '２六の先手の歩']
        ),
        alt: '銀を２七に進めるの局面。２七に先手の銀、２六に先手の歩'
      },
      {
        id: 'funagakoi-kyusen-09',
        ply: 15,
        title: '銀を３六に出す',
        body: ['銀が３六に出ました。斜めに繰り出して、相手の陣へ近づく攻めです。'],
        highlights: tacticMarks(
          [cell('３六', '先手の銀'), '３六の先手の銀'],
          [cell('３七', '先手の歩'), '３七の先手の歩']
        ),
        alt: '銀を３六に出すの局面。３六に先手の銀、３七に先手の歩'
      },
      {
        id: 'funagakoi-kyusen-10',
        ply: 17,
        title: '４六に歩を突く',
        body: ['４六に歩を突いて、銀の動きを助けます。'],
        highlights: tacticMarks(
          [cell('４六', '先手の歩'), '４六の先手の歩'],
          [cell('３六', '先手の銀'), '３六の先手の銀']
        ),
        alt: '４六に歩を突くの局面。４六に先手の歩、３六に先手の銀'
      },
      {
        id: 'funagakoi-kyusen-11',
        ply: 18,
        title: '囲いと攻めの形',
        body: [
          '舟囲いで玉を守りつつ、銀が前に出ました。守りが薄くなりすぎる前に、早めに攻めるのがこの戦法の持ち味です。'
        ],
        highlights: tacticMarks(
          [cell('７八', '先手の王'), '７八の先手の王'],
          [cell('６九', '先手の金'), '６九の先手の金'],
          [cell('５八', '先手の金'), '５八の先手の金'],
          [cell('３六', '先手の銀'), '３六の先手の銀']
        ),
        alt: '囲いと攻めの形の局面。７八に先手の王、６九に先手の金、５八に先手の金、３六に先手の銀'
      }
    ]
  },
  {
    id: 'hidari-mino',
    title: '左美濃',
    summary: '居飛車の側が、玉を左（８八付近）に寄せて美濃囲いを作り、振り飛車に備える戦法です。',
    scenes: [
      {
        id: 'hidari-mino-01',
        ply: 1,
        title: '角の道を開く',
        body: ['７六に歩を突いて、角の道を開きます。居飛車の側の最初の一手です。'],
        highlights: tacticMarks(
          [cell('７六', '先手の歩'), '７六の先手の歩'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '角の道を開くの局面。７六に先手の歩、８八に先手の角'
      },
      {
        id: 'hidari-mino-02',
        ply: 3,
        title: '角を交換する',
        body: ['角で相手の角を取ります。このあと玉が通る道を空けるための手です。'],
        highlights: tacticMarks([cell('２二', '先手の馬'), '２二の先手の馬']),
        alt: '角を交換するの局面。２二に先手の馬'
      },
      {
        id: 'hidari-mino-03',
        ply: 4,
        title: '角交換が終わる',
        body: [
          '後手が銀で取り返し、お互いに角を持ち駒にしました。先手の角が８八から消え、玉の通り道が空きました。'
        ],
        highlights: tacticMarks(
          [cell('２二', '後手の銀'), '２二の後手の銀'],
          [hand('先手', '角'), '先手の持ち駒の角'],
          [hand('後手', '角'), '後手の持ち駒の角']
        ),
        alt: '角交換が終わるの局面。２二に後手の銀、先手の持ち駒に角、後手の持ち駒に角'
      },
      {
        id: 'hidari-mino-04',
        ply: 5,
        title: '玉を６八へ',
        body: ['玉を左に動かし始めます。左美濃は、玉が左側へ移動して囲います。'],
        highlights: tacticMarks([cell('６八', '先手の王'), '６八の先手の王']),
        alt: '玉を６八への局面。６八に先手の王'
      },
      {
        id: 'hidari-mino-05',
        ply: 6,
        title: '後手が飛車を振る',
        body: [
          '後手は飛車を６二に振りました（四間飛車）。先手は飛車を動かさず、居飛車で戦います。'
        ],
        highlights: tacticMarks([cell('６二', '後手の飛'), '６二の後手の飛']),
        alt: '後手が飛車を振るの局面。６二に後手の飛'
      },
      {
        id: 'hidari-mino-06',
        ply: 7,
        title: '玉を７八へ',
        body: ['玉をもう一つ左へ進めます。'],
        highlights: tacticMarks([cell('７八', '先手の王'), '７八の先手の王']),
        alt: '玉を７八への局面。７八に先手の王'
      },
      {
        id: 'hidari-mino-07',
        ply: 9,
        title: '玉を８八に入れる',
        body: ['玉が８八に入りました。端に近く、攻められにくい場所です。'],
        highlights: tacticMarks([cell('８八', '先手の王'), '８八の先手の王']),
        alt: '玉を８八に入れるの局面。８八に先手の王'
      },
      {
        id: 'hidari-mino-08',
        ply: 11,
        title: '銀を７八に上げる',
        body: ['銀を７八に上げて、玉のすぐ隣で守ります。'],
        highlights: tacticMarks(
          [cell('７八', '先手の銀'), '７八の先手の銀'],
          [cell('８八', '先手の王'), '８八の先手の王']
        ),
        alt: '銀を７八に上げるの局面。７八に先手の銀、８八に先手の王'
      },
      {
        id: 'hidari-mino-09',
        ply: 13,
        title: '左美濃の完成',
        body: [
          '金を５八に寄せました。玉・銀・金・金がそろい、これが左美濃（美濃囲いを左側に作った形）です。'
        ],
        highlights: tacticMarks(
          [cell('８八', '先手の王'), '８八の先手の王'],
          [cell('７八', '先手の銀'), '７八の先手の銀'],
          [cell('６九', '先手の金'), '６九の先手の金'],
          [cell('５八', '先手の金'), '５八の先手の金']
        ),
        alt: '左美濃の完成の局面。８八に先手の王、７八に先手の銀、６九に先手の金、５八に先手の金'
      },
      {
        id: 'hidari-mino-10',
        ply: 15,
        title: '８六に歩を突く',
        body: ['８六に歩を突きます。玉の頭の銀を上げる準備で、さらに固くする第一歩です。'],
        highlights: tacticMarks([cell('８六', '先手の歩'), '８六の先手の歩']),
        alt: '８六に歩を突くの局面。８六に先手の歩'
      },
      {
        id: 'hidari-mino-11',
        ply: 17,
        title: '銀を８七に上げる',
        body: [
          '銀を８七に上げます。玉の真上にかぶせるように置くので、銀冠（ぎんかんむり）の形に近づきます。'
        ],
        highlights: tacticMarks(
          [cell('８七', '先手の銀'), '８七の先手の銀'],
          [cell('８八', '先手の王'), '８八の先手の王']
        ),
        alt: '銀を８七に上げるの局面。８七に先手の銀、８八に先手の王'
      },
      {
        id: 'hidari-mino-12',
        ply: 19,
        title: '銀冠の完成',
        body: [
          '金を７八に寄せて、銀冠になりました。玉は８八、銀は８七、金は７八と５八にいて、上からの攻めに強い形です。'
        ],
        highlights: tacticMarks(
          [cell('８八', '先手の王'), '８八の先手の王'],
          [cell('８七', '先手の銀'), '８七の先手の銀'],
          [cell('７八', '先手の金'), '７八の先手の金'],
          [cell('５八', '先手の金'), '５八の先手の金']
        ),
        alt: '銀冠の完成の局面。８八に先手の王、８七に先手の銀、７八に先手の金、５八に先手の金'
      }
    ]
  },
  {
    id: 'fujii-system',
    title: '藤井システム',
    summary:
      '四間飛車の側が、玉を囲う前に端歩や桂・銀で早めに攻めて、穴熊を目指す相手をじゃまする戦法です。',
    scenes: [
      {
        id: 'fujii-system-01',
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
        id: 'fujii-system-02',
        ply: 3,
        title: '６六に歩を突く',
        body: ['６六に歩を突いて、飛車を振る準備をします。'],
        highlights: tacticMarks([cell('６六', '先手の歩'), '６六の先手の歩']),
        alt: '６六に歩を突くの局面。６六に先手の歩'
      },
      {
        id: 'fujii-system-03',
        ply: 4,
        title: '後手が角を動かす',
        body: ['後手は角を３三に上がりました。玉を隅に入れる道を作っています。'],
        highlights: tacticMarks([cell('３三', '後手の角'), '３三の後手の角']),
        alt: '後手が角を動かすの局面。３三に後手の角'
      },
      {
        id: 'fujii-system-04',
        ply: 5,
        title: '飛車を６八に振る',
        body: ['飛車を６八に振りました。四間飛車ですが、玉は囲わずそのままにします。'],
        highlights: tacticMarks(
          [cell('６八', '先手の飛'), '６八の先手の飛'],
          [cell('５九', '先手の王'), '５九の先手の王']
        ),
        alt: '飛車を６八に振るの局面。６八に先手の飛、５九に先手の王'
      },
      {
        id: 'fujii-system-05',
        ply: 6,
        title: '後手は穴熊を目指す',
        body: ['後手は香を１二に上げました。１一の隅に玉を入れる準備です。'],
        highlights: tacticMarks([cell('１二', '後手の香'), '１二の後手の香']),
        alt: '後手は穴熊を目指すの局面。１二に後手の香'
      },
      {
        id: 'fujii-system-06',
        ply: 7,
        title: '端の歩を突く',
        body: ['玉を囲う前に、１六に端の歩を突きます。早めに端から仕掛ける作戦です。'],
        highlights: tacticMarks(
          [cell('１六', '先手の歩'), '１六の先手の歩'],
          [cell('５九', '先手の王'), '５九の先手の王']
        ),
        alt: '端の歩を突くの局面。１六に先手の歩、５九に先手の王'
      },
      {
        id: 'fujii-system-07',
        ply: 9,
        title: 'さらに端の歩を進める',
        body: ['歩を１五まで進めます。後手の王が入ろうとしている隅に、にらみを利かせます。'],
        highlights: tacticMarks(
          [cell('１五', '先手の歩'), '１五の先手の歩'],
          [cell('４二', '後手の王'), '４二の後手の王']
        ),
        alt: 'さらに端の歩を進めるの局面。１五に先手の歩、４二に後手の王'
      },
      {
        id: 'fujii-system-08',
        ply: 11,
        title: '３六に歩を突く',
        body: ['３六に歩を突いて、桂が跳ねる場所を空けます。'],
        highlights: tacticMarks(
          [cell('３六', '先手の歩'), '３六の先手の歩'],
          [cell('３二', '後手の王'), '３二の後手の王']
        ),
        alt: '３六に歩を突くの局面。３六に先手の歩、３二に後手の王'
      },
      {
        id: 'fujii-system-09',
        ply: 13,
        title: '桂を３七に跳ねる',
        body: ['桂を３七に跳ねて、攻めの駒を前に出します。玉はまだ５九に残したままです。'],
        highlights: tacticMarks(
          [cell('３七', '先手の桂'), '３七の先手の桂'],
          [cell('５九', '先手の王'), '５九の先手の王']
        ),
        alt: '桂を３七に跳ねるの局面。３七に先手の桂、５九に先手の王'
      },
      {
        id: 'fujii-system-10',
        ply: 14,
        title: '後手の王が隅へ',
        body: ['後手は玉を１一の隅に入れました。穴熊に近づいていますが、まだ金や銀が足りません。'],
        highlights: tacticMarks(
          [cell('１一', '後手の王'), '１一の後手の王'],
          [cell('１二', '後手の香'), '１二の後手の香']
        ),
        alt: '後手の王が隅への局面。１一に後手の王、１二に後手の香'
      },
      {
        id: 'fujii-system-11',
        ply: 15,
        title: '銀を４八に上げる',
        body: ['銀を４八に上げて、桂を支えます。'],
        highlights: tacticMarks(
          [cell('４八', '先手の銀'), '４八の先手の銀'],
          [cell('３七', '先手の桂'), '３七の先手の桂']
        ),
        alt: '銀を４八に上げるの局面。４八に先手の銀、３七に先手の桂'
      },
      {
        id: 'fujii-system-12',
        ply: 17,
        title: '桂を２五に跳ねる',
        body: [
          '桂をもう一度２五に跳ねて、後手の陣地に近づけます。囲いが完成する前に攻めるのがねらいです。'
        ],
        highlights: tacticMarks(
          [cell('２五', '先手の桂'), '２五の先手の桂'],
          [cell('５九', '先手の王'), '５九の先手の王']
        ),
        alt: '桂を２五に跳ねるの局面。２五に先手の桂、５九に先手の王'
      },
      {
        id: 'fujii-system-13',
        ply: 19,
        title: '１四に歩を突く',
        body: [
          '１四に歩を突いて、後手の隅を直接攻めます。居玉のまま攻め続けるのが、この戦法の特徴です。'
        ],
        highlights: tacticMarks(
          [cell('１四', '先手の歩'), '１四の先手の歩'],
          [cell('２五', '先手の桂'), '２五の先手の桂'],
          [cell('５九', '先手の王'), '５九の先手の王']
        ),
        alt: '１四に歩を突くの局面。１四に先手の歩、２五に先手の桂、５九に先手の王'
      }
    ]
  },
  {
    id: 'kakukoukan-shikenbisha',
    title: '角交換四間飛車',
    summary:
      '角道を止めずに角を交換してから飛車を６筋に振り、持ち駒の角を使って攻める四間飛車の戦法です。',
    scenes: [
      {
        id: 'kakukoukan-shikenbisha-01',
        ply: 1,
        title: '角の道を開く',
        body: ['７六に歩を突いて、角の道を開きます。この戦法は、角の道を止めないのが特徴です。'],
        highlights: tacticMarks(
          [cell('７六', '先手の歩'), '７六の先手の歩'],
          [cell('８八', '先手の角'), '８八の先手の角']
        ),
        alt: '角の道を開くの局面。７六に先手の歩、８八に先手の角'
      },
      {
        id: 'kakukoukan-shikenbisha-02',
        ply: 3,
        title: '角を交換する',
        body: [
          '後手も角の道を開いたので、角を成って２二の角を取ります。先手は角を持ち駒にしました。'
        ],
        highlights: tacticMarks(
          [cell('２二', '先手の馬'), '２二の先手の馬'],
          [hand('先手', '角'), '先手の持ち駒の角']
        ),
        alt: '角を交換するの局面。２二に先手の馬、先手の持ち駒に角'
      },
      {
        id: 'kakukoukan-shikenbisha-03',
        ply: 4,
        title: '後手も角を取り返す',
        body: ['後手は銀で２二の馬を取り返しました。これで両方が角を持ち駒にした形です。'],
        highlights: tacticMarks(
          [cell('２二', '後手の銀'), '２二の後手の銀'],
          [hand('後手', '角'), '後手の持ち駒の角']
        ),
        alt: '後手も角を取り返すの局面。２二に後手の銀、後手の持ち駒に角'
      },
      {
        id: 'kakukoukan-shikenbisha-04',
        ply: 5,
        title: '飛車を６八に振る',
        body: ['飛車を２八から６八に動かします。角を交換したあとで、四間飛車にします。'],
        highlights: tacticMarks([cell('６八', '先手の飛'), '６八の先手の飛']),
        alt: '飛車を６八に振るの局面。６八に先手の飛'
      },
      {
        id: 'kakukoukan-shikenbisha-05',
        ply: 7,
        title: '金を７八に上げる',
        body: [
          '金を７八に上げて、７九の銀と合わせます。持ち角を打ち込まれやすい８八の場所に、隙を作らないためです。'
        ],
        highlights: tacticMarks(
          [cell('７八', '先手の金'), '７八の先手の金'],
          [cell('７九', '先手の銀'), '７九の先手の銀']
        ),
        alt: '金を７八に上げるの局面。７八に先手の金、７九に先手の銀'
      },
      {
        id: 'kakukoukan-shikenbisha-06',
        ply: 9,
        title: '玉を４八へ',
        body: ['玉を右へ動かして、囲いを作り始めます。'],
        highlights: tacticMarks([cell('４八', '先手の王'), '４八の先手の王']),
        alt: '玉を４八への局面。４八に先手の王'
      },
      {
        id: 'kakukoukan-shikenbisha-07',
        ply: 11,
        title: '玉を３八へ',
        body: ['玉をもう一つ右へ寄せます。'],
        highlights: tacticMarks([cell('３八', '先手の王'), '３八の先手の王']),
        alt: '玉を３八への局面。３八に先手の王'
      },
      {
        id: 'kakukoukan-shikenbisha-08',
        ply: 13,
        title: '玉を２八に入れる',
        body: ['玉が２八に入りました。飛車を振ったので、玉は端に近い場所で守られます。'],
        highlights: tacticMarks([cell('２八', '先手の王'), '２八の先手の王']),
        alt: '玉を２八に入れるの局面。２八に先手の王'
      },
      {
        id: 'kakukoukan-shikenbisha-09',
        ply: 15,
        title: '銀を３八に上げる',
        body: [
          '銀を３八に上げて、玉のすぐ隣を固めます。相手が角を打ってきても、すぐに崩れにくい形です。'
        ],
        highlights: tacticMarks(
          [cell('３八', '先手の銀'), '３八の先手の銀'],
          [cell('２八', '先手の王'), '２八の先手の王']
        ),
        alt: '銀を３八に上げるの局面。３八に先手の銀、２八に先手の王'
      },
      {
        id: 'kakukoukan-shikenbisha-10',
        ply: 17,
        title: '５六に歩を突く',
        body: ['５六に歩を突きます。このあと打つ角を、後ろから支える歩です。'],
        highlights: tacticMarks([cell('５六', '先手の歩'), '５六の先手の歩']),
        alt: '５六に歩を突くの局面。５六に先手の歩'
      },
      {
        id: 'kakukoukan-shikenbisha-11',
        ply: 19,
        title: '４六に歩を突く',
        body: ['４六にも歩を突いて、攻めの準備を進めます。'],
        highlights: tacticMarks([cell('４六', '先手の歩'), '４六の先手の歩']),
        alt: '４六に歩を突くの局面。４六に先手の歩'
      },
      {
        id: 'kakukoukan-shikenbisha-12',
        ply: 21,
        title: '持ち角を打つ',
        body: [
          '持ち駒の角を５五に打ちます。５六の歩に支えられ、斜めに２二の銀をにらんで、後手に守りを強います。'
        ],
        highlights: tacticMarks(
          [cell('５五', '先手の角'), '５五の先手の角'],
          [cell('５六', '先手の歩'), '５六の先手の歩'],
          [cell('２二', '後手の銀'), '２二の後手の銀']
        ),
        alt: '持ち角を打つの局面。５五に先手の角、５六に先手の歩、２二に後手の銀'
      }
    ]
  },
  {
    id: 'shikenbisha-anaguma',
    title: '四間飛車穴熊',
    summary: '飛車を６筋に振り、玉を１九の隅に入れて固く守ってから戦う、振り飛車の穴熊の戦法です。',
    scenes: [
      {
        id: 'shikenbisha-anaguma-01',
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
        id: 'shikenbisha-anaguma-02',
        ply: 3,
        title: '６六に歩を突く',
        body: ['６六に歩を突いて、角の道を止めます。飛車を振る準備です。'],
        highlights: tacticMarks([cell('６六', '先手の歩'), '６六の先手の歩']),
        alt: '６六に歩を突くの局面。６六に先手の歩'
      },
      {
        id: 'shikenbisha-anaguma-03',
        ply: 5,
        title: '飛車を６八に振る',
        body: ['飛車を２八から６八へ動かします。これが四間飛車です。'],
        highlights: tacticMarks([cell('６八', '先手の飛'), '６八の先手の飛']),
        alt: '飛車を６八に振るの局面。６八に先手の飛'
      },
      {
        id: 'shikenbisha-anaguma-04',
        ply: 7,
        title: '香を１八に上げる',
        body: ['香を１八に上げます。穴熊の玉が入る１九の隅を、先に空けておきます。'],
        highlights: tacticMarks([cell('１八', '先手の香'), '１八の先手の香']),
        alt: '香を１八に上げるの局面。１八に先手の香'
      },
      {
        id: 'shikenbisha-anaguma-05',
        ply: 9,
        title: '玉を４八へ',
        body: ['玉を右へ動かし始めます。穴熊は、玉が隅まで長い道のりを歩きます。'],
        highlights: tacticMarks([cell('４八', '先手の王'), '４八の先手の王']),
        alt: '玉を４八への局面。４八に先手の王'
      },
      {
        id: 'shikenbisha-anaguma-06',
        ply: 11,
        title: '玉を３八へ',
        body: ['玉をもう一つ右へ進めます。'],
        highlights: tacticMarks([cell('３八', '先手の王'), '３八の先手の王']),
        alt: '玉を３八への局面。３八に先手の王'
      },
      {
        id: 'shikenbisha-anaguma-07',
        ply: 13,
        title: '玉を２八へ',
        body: ['玉が２八に来ました。隅まであと一歩です。'],
        highlights: tacticMarks([cell('２八', '先手の王'), '２八の先手の王']),
        alt: '玉を２八への局面。２八に先手の王'
      },
      {
        id: 'shikenbisha-anaguma-08',
        ply: 15,
        title: '玉を１九に入れる',
        body: ['玉が１九の隅に入りました。香と桂が玉のそばにいて、守りを手伝います。'],
        highlights: tacticMarks(
          [cell('１九', '先手の王'), '１九の先手の王'],
          [cell('１八', '先手の香'), '１八の先手の香'],
          [cell('２九', '先手の桂'), '２九の先手の桂']
        ),
        alt: '玉を１九に入れるの局面。１九に先手の王、１八に先手の香、２九に先手の桂'
      },
      {
        id: 'shikenbisha-anaguma-09',
        ply: 17,
        title: '銀を２八に上げる',
        body: ['銀を２八に上げて、玉の前をふさぎます。穴熊の形になってきました。'],
        highlights: tacticMarks(
          [cell('２八', '先手の銀'), '２八の先手の銀'],
          [cell('１九', '先手の王'), '１九の先手の王']
        ),
        alt: '銀を２八に上げるの局面。２八に先手の銀、１九に先手の王'
      },
      {
        id: 'shikenbisha-anaguma-10',
        ply: 19,
        title: '金を３八に寄せる',
        body: ['金を３八に寄せて、銀のとなりを固めます。'],
        highlights: tacticMarks(
          [cell('３八', '先手の金'), '３八の先手の金'],
          [cell('２八', '先手の銀'), '２八の先手の銀']
        ),
        alt: '金を３八に寄せるの局面。３八に先手の金、２八に先手の銀'
      },
      {
        id: 'shikenbisha-anaguma-11',
        ply: 21,
        title: 'もう一枚の金も寄せる',
        body: ['残りの金を５八に動かして、玉のほうへ近づけます。'],
        highlights: tacticMarks([cell('５八', '先手の金'), '５八の先手の金']),
        alt: 'もう一枚の金も寄せるの局面。５八に先手の金'
      },
      {
        id: 'shikenbisha-anaguma-12',
        ply: 23,
        title: '穴熊の完成',
        body: [
          '金を４八に置いて、穴熊が完成しました。玉・銀・金・金が玉を囲み、とても崩れにくい形です。'
        ],
        highlights: tacticMarks(
          [cell('１九', '先手の王'), '１九の先手の王'],
          [cell('２八', '先手の銀'), '２八の先手の銀'],
          [cell('３八', '先手の金'), '３八の先手の金'],
          [cell('４八', '先手の金'), '４八の先手の金']
        ),
        alt: '穴熊の完成の局面。１九に先手の王、２八に先手の銀、３八に先手の金、４八に先手の金'
      }
    ]
  },
  {
    id: 'aifuribisha',
    title: '相振り飛車',
    summary: '先手も後手も飛車を振る形で、玉を囲ったあと、相手の玉がいる側の筋から攻める戦法です。',
    scenes: [
      {
        id: 'aifuribisha-01',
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
        id: 'aifuribisha-02',
        ply: 3,
        title: '飛車を７八に振る',
        body: ['飛車を２八から７八へ動かします。これが三間飛車です。'],
        highlights: tacticMarks([cell('７八', '先手の飛'), '７八の先手の飛']),
        alt: '飛車を７八に振るの局面。７八に先手の飛'
      },
      {
        id: 'aifuribisha-03',
        ply: 4,
        title: '後手も飛車を振る',
        body: ['後手も飛車を４二へ振りました。双方が飛車を振る形を相振り飛車と呼びます。'],
        highlights: tacticMarks([cell('４二', '後手の飛'), '４二の後手の飛']),
        alt: '後手も飛車を振るの局面。４二に後手の飛'
      },
      {
        id: 'aifuribisha-04',
        ply: 5,
        title: '玉を４八へ',
        body: ['玉を右側へ動かし始めます。飛車の反対側に囲うのが基本です。'],
        highlights: tacticMarks([cell('４八', '先手の王'), '４八の先手の王']),
        alt: '玉を４八への局面。４八に先手の王'
      },
      {
        id: 'aifuribisha-05',
        ply: 7,
        title: '玉を３八へ',
        body: ['玉をもう一つ右へ寄せます。'],
        highlights: tacticMarks([cell('３八', '先手の王'), '３八の先手の王']),
        alt: '玉を３八への局面。３八に先手の王'
      },
      {
        id: 'aifuribisha-06',
        ply: 9,
        title: '玉を２八に入れる',
        body: ['玉が２八に入りました。飛車から遠く、攻められにくい場所です。'],
        highlights: tacticMarks(
          [cell('２八', '先手の王'), '２八の先手の王'],
          [cell('７八', '先手の飛'), '７八の先手の飛']
        ),
        alt: '玉を２八に入れるの局面。２八に先手の王、７八に先手の飛'
      },
      {
        id: 'aifuribisha-07',
        ply: 10,
        title: '後手の玉は反対側',
        body: ['後手の玉は８二に入りました。先手の飛車がいる７筋に近い側です。'],
        highlights: tacticMarks(
          [cell('８二', '後手の王'), '８二の後手の王'],
          [cell('７八', '先手の飛'), '７八の先手の飛']
        ),
        alt: '後手の玉は反対側の局面。８二に後手の王、７八に先手の飛'
      },
      {
        id: 'aifuribisha-08',
        ply: 11,
        title: '銀を３八に上げる',
        body: ['銀を３八に上げて、玉のすぐ隣で守ります。'],
        highlights: tacticMarks(
          [cell('３八', '先手の銀'), '３八の先手の銀'],
          [cell('２八', '先手の王'), '２八の先手の王']
        ),
        alt: '銀を３八に上げるの局面。３八に先手の銀、２八に先手の王'
      },
      {
        id: 'aifuribisha-09',
        ply: 13,
        title: '金を４八に寄せる',
        body: ['金を４八に寄せて、玉の囲いを固めます。'],
        highlights: tacticMarks(
          [cell('４八', '先手の金'), '４八の先手の金'],
          [cell('３八', '先手の銀'), '３八の先手の銀'],
          [cell('２八', '先手の王'), '２八の先手の王']
        ),
        alt: '金を４八に寄せるの局面。４八に先手の金、３八に先手の銀、２八に先手の王'
      },
      {
        id: 'aifuribisha-10',
        ply: 15,
        title: '飛車の前の歩を進める',
        body: ['７五に歩を進めて、７筋から攻める準備をします。'],
        highlights: tacticMarks(
          [cell('７五', '先手の歩'), '７五の先手の歩'],
          [cell('７八', '先手の飛'), '７八の先手の飛']
        ),
        alt: '飛車の前の歩を進めるの局面。７五に先手の歩、７八に先手の飛'
      },
      {
        id: 'aifuribisha-11',
        ply: 17,
        title: '相手の玉の側を攻める',
        body: ['７四に歩を突きました。後手の玉に近い７筋から、攻めを始めます。'],
        highlights: tacticMarks(
          [cell('７四', '先手の歩'), '７四の先手の歩'],
          [cell('７三', '後手の歩'), '７三の後手の歩'],
          [cell('８二', '後手の王'), '８二の後手の王']
        ),
        alt: '相手の玉の側を攻めるの局面。７四に先手の歩、７三に後手の歩、８二に後手の王'
      },
      {
        id: 'aifuribisha-12',
        ply: 19,
        title: '飛車で歩を取る',
        body: ['後手が歩で取ってきたので、飛車で取り返し、７四に出ます。'],
        highlights: tacticMarks(
          [cell('７四', '先手の飛'), '７四の先手の飛'],
          [cell('８二', '後手の王'), '８二の後手の王']
        ),
        alt: '飛車で歩を取るの局面。７四に先手の飛、８二に後手の王'
      }
    ]
  },
  {
    id: 'onigoroshi',
    title: '鬼殺し',
    summary:
      '早い段階で桂を７七、６五と跳ねて相手の駒を狙う奇襲戦法で、相手が気づかないと大きく得をしますが、正しく受けられると無理攻めになりやすい戦法です。',
    scenes: [
      {
        id: 'onigoroshi-01',
        ply: 1,
        title: '７六に歩を突く',
        body: ['７六に歩を突きます。７七のマスが空き、桂が跳ねる場所になります。'],
        highlights: tacticMarks([cell('７六', '先手の歩'), '７六の先手の歩']),
        alt: '７六に歩を突くの局面。７六に先手の歩'
      },
      {
        id: 'onigoroshi-02',
        ply: 2,
        title: '後手は飛車先を進める',
        body: ['後手は８四に歩を突きました。まだ先手の狙いには気づいていません。'],
        highlights: tacticMarks([cell('８四', '後手の歩'), '８四の後手の歩']),
        alt: '後手は飛車先を進めるの局面。８四に後手の歩'
      },
      {
        id: 'onigoroshi-03',
        ply: 3,
        title: '桂を７七に跳ねる',
        body: ['桂を８九から７七へ跳ねます。ここが鬼殺しの最初の一手です。'],
        highlights: tacticMarks([cell('７七', '先手の桂'), '７七の先手の桂']),
        alt: '桂を７七に跳ねるの局面。７七に先手の桂'
      },
      {
        id: 'onigoroshi-04',
        ply: 4,
        title: '後手がさらに進む',
        body: ['後手は８五に歩を進めました。先手の桂が次に何を狙うか、まだ見えていません。'],
        highlights: tacticMarks(
          [cell('８五', '後手の歩'), '８五の後手の歩'],
          [cell('７七', '先手の桂'), '７七の先手の桂']
        ),
        alt: '後手がさらに進むの局面。８五に後手の歩、７七に先手の桂'
      },
      {
        id: 'onigoroshi-05',
        ply: 5,
        title: '桂を６五に跳ねる',
        body: ['桂を６五に跳ねました。７三の歩を取って、成りながら飛車に当てる狙いです。'],
        highlights: tacticMarks(
          [cell('６五', '先手の桂'), '６五の先手の桂'],
          [cell('７三', '後手の歩'), '７三の後手の歩'],
          [cell('８二', '後手の飛'), '８二の後手の飛']
        ),
        alt: '桂を６五に跳ねるの局面。６五に先手の桂、７三に後手の歩、８二に後手の飛'
      },
      {
        id: 'onigoroshi-06',
        ply: 6,
        title: '正しい受けは銀',
        body: [
          '後手は銀を６二に上げ、７三と５三の両方を守りました。これで桂がどちらに跳ねても取り返せます。'
        ],
        highlights: tacticMarks(
          [cell('６二', '後手の銀'), '６二の後手の銀'],
          [cell('７三', '後手の歩'), '７三の後手の歩'],
          [cell('５三', '後手の歩'), '５三の後手の歩']
        ),
        alt: '正しい受けは銀の局面。６二に後手の銀、７三に後手の歩、５三に後手の歩'
      },
      {
        id: 'onigoroshi-07',
        ply: 7,
        title: '歩で桂を支える',
        body: ['先手は６六に歩を突き、６五の桂を歩で支えます。'],
        highlights: tacticMarks(
          [cell('６六', '先手の歩'), '６六の先手の歩'],
          [cell('６五', '先手の桂'), '６五の先手の桂']
        ),
        alt: '歩で桂を支えるの局面。６六に先手の歩、６五に先手の桂'
      },
      {
        id: 'onigoroshi-08',
        ply: 8,
        title: '桂が追われる',
        body: [
          '後手が６四に歩を突き、６五の桂に当てました。桂は前にしか進めず、跳ねる先の７三と５三はどちらも銀が守っています。'
        ],
        highlights: tacticMarks(
          [cell('６四', '後手の歩'), '６四の後手の歩'],
          [cell('６五', '先手の桂'), '６五の先手の桂'],
          [cell('７三', '後手の歩'), '７三の後手の歩'],
          [cell('５三', '後手の歩'), '５三の後手の歩']
        ),
        alt: '桂が追われるの局面。６四に後手の歩、６五に先手の桂、７三に後手の歩、５三に後手の歩'
      },
      {
        id: 'onigoroshi-09',
        ply: 9,
        title: '桂で歩を取る',
        body: ['桂は７三の歩を取って成りますが、６二の銀に取り返されてしまいます。'],
        highlights: tacticMarks(
          [cell('７三', '先手の成桂'), '７三の先手の成桂'],
          [cell('６二', '後手の銀'), '６二の後手の銀']
        ),
        alt: '桂で歩を取るの局面。７三に先手の成桂、６二に後手の銀'
      },
      {
        id: 'onigoroshi-10',
        ply: 10,
        title: '桂を失ってしまう',
        body: [
          '銀が７三の成桂を取りました。先手は歩を取っただけで桂を失い、奇襲は受けられると損をします。'
        ],
        highlights: tacticMarks(
          [cell('７三', '後手の銀'), '７三の後手の銀'],
          [hand('先手', '歩'), '先手の持ち駒の歩'],
          [hand('後手', '桂'), '後手の持ち駒の桂']
        ),
        alt: '桂を失ってしまうの局面。７三に後手の銀、先手の持ち駒に歩、後手の持ち駒に桂'
      }
    ]
  }
]
