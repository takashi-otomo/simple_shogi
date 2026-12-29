/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    // 書体の小さなファイルを CSS に埋め込まない。使う文字の分だけ読み込ませ、CSP でも data: を許さずに済ませる
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined)
  },
  server: {
    host: '0.0.0.0',
    port: 8080,
    // ガイド撮影用の guide コンテナから http://frontend:8080 で開くため
    allowedHosts: ['frontend'],
    // オンラインの対局を手元で試すとき、サーバーの場所を渡す（例: http://localhost:8787）
    proxy: process.env.ONLINE_SERVER
      ? { '/api': { target: process.env.ONLINE_SERVER, ws: true } }
      : undefined,
    watch: {
      usePolling: true // Docker環境でのホットリロード用
    }
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // ブラウザの E2E テスト（Playwright）は vitest では実行しない
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    css: true,
    restoreMocks: true,
    coverage: {
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx']
    }
  }
})
