/** USI のソフトを 1 つのファイルにまとめ、起動用のファイルを付ける。使い方: npm run usi:build */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { ENGINE_FILE, LAUNCHER } from './launchers'

const root = fileURLToPath(new URL('../..', import.meta.url))
const outDir = join(root, 'dist-usi')

await build({
  root,
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  build: {
    outDir,
    emptyOutDir: true,
    ssr: 'scripts/usi/main.ts',
    target: 'node22',
    // 読みの WebAssembly も、1 つのファイルの中に入れる
    assetsInlineLimit: Infinity,
    rollupOptions: { output: { entryFileNames: ENGINE_FILE } }
  }
})
writeFileSync(join(outDir, 'shogi-cpu.sh'), LAUNCHER, { mode: 0o755 })
console.log(`書き出し: ${outDir}`)
