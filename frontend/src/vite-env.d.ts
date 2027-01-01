/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'true' なら、本番ビルドでも ?scenario=<名前> を使える（ガイドの撮影用） */
  readonly VITE_GUIDE_SCENARIOS?: string
  /** Google Analytics の測定 ID（G- で始まる）。なければ、何も送らない */
  readonly VITE_GA_ID?: string
  /** 'on' なら、オンラインの対局を使える。サーバー（/api）があるときだけ渡す */
  readonly VITE_ONLINE?: string
  /** 'on' なら、開発サーバーの「遊び方」に、全身で動く案内役を出す（公開するビルドでは効かない） */
  readonly VITE_GUIDE_FULLBODY?: string
  /** ストーリーの勝ち進みの署名を確かめる、サーバーの公開鍵（「x.y」）。なければ、進みを端末だけで決める */
  readonly VITE_STORY_KEY?: string
}
