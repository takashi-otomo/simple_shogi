/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'true' なら、本番ビルドでも ?scenario=<名前> を使える（ガイドの撮影用） */
  readonly VITE_GUIDE_SCENARIOS?: string
}
