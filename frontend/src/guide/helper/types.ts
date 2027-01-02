/** 案内役の姿。イトハは絵を替え、京子は手と表情を変える */
export type HelperPose = 'talk' | 'point' | 'show' | 'think' | 'cheer' | 'joy'

export interface HelperLine {
  pose: HelperPose
  text: string
  /** 口を動かすための読み。助詞は聞こえるとおり（は→わ、を→お）に書く */
  yomi: string
}

/** 1 つの図の説明 */
export interface HelperTalk {
  greeting: HelperLine
  /** 図の番号の順に並べる */
  points: readonly HelperLine[]
}

/** 案内役を動かす仕組み */
export interface HelperRig {
  /** 姿や表情を変える */
  act(pose: HelperPose): void
  /** 見る先。null なら正面 */
  look(target: Element | null): void
  /** 読みがなに合わせて口を動かす。rate は、ふつうの速さに対する時間の倍率 */
  speak(yomi: string, rate?: number): void
  hush(): void
  /** 枠から出て全身で立つか、枠の中へ戻るか */
  stand?(standing: boolean): void
  /** 交代で消える動きを始める */
  leave?(): void
  destroy(): void
}
