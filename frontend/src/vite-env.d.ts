/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'true' なら、本番ビルドでも ?scenario=<名前> を使える（ガイドの撮影用） */
  readonly VITE_GUIDE_SCENARIOS?: string
  /** Google Analytics の測定 ID（G- で始まる）。なければ、何も送らない */
  readonly VITE_GA_ID?: string
  /** 'on' なら、オンラインの対局を使える。サーバー（/api）があるときだけ渡す */
  readonly VITE_ONLINE?: string
}
