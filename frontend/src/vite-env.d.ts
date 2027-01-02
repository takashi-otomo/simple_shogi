/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'true' なら、本番ビルドでも ?scenario=<名前> を使える（ガイドの撮影用） */
  readonly VITE_GUIDE_SCENARIOS?: string
  /** Google Analytics の測定 ID（G- で始まる）。なければ、何も送らない */
  readonly VITE_GA_ID?: string
  /** 'on' なら、オンラインの対局を使える。サーバー（/api）があるときだけ渡す */
  readonly VITE_ONLINE?: string
  /** 'on' なら、「遊び方」に 3 人目の案内役を出す。絵（src/guide/fullbody/parts）があるときだけ渡す */
  readonly VITE_GUIDE_NARU?: string
  /** 'on' なら、「遊び方」に 3D の案内役を出す。モデル（src/guide/three/models）があるときだけ渡す */
  readonly VITE_GUIDE_3D?: string
  /** ストーリーの勝ち進みの署名を確かめる、サーバーの公開鍵（「x.y」）。なければ、進みを端末だけで決める */
  readonly VITE_STORY_KEY?: string
}
