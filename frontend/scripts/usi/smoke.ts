/**
 * まとめたファイルを、起動用のファイルから動かして確かめる。Windows と Mac の CI でも使う。
 * 空白と日本語を含むフォルダーに写し、別のフォルダーから起動する。使い方: npm run usi:smoke（usi:build の後）
 */
import { spawn } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const LIMIT_MS = 20_000
const base = mkdtempSync(join(tmpdir(), 'usi-'))
const folder = join(base, '将棋 ソフト')
cpSync(fileURLToPath(new URL('../../dist-usi', import.meta.url)), folder, { recursive: true })

const windows = process.platform === 'win32'
const engine = windows
  ? spawn(`"${join(folder, 'shogi-cpu.cmd')}"`, { shell: true, cwd: tmpdir() })
  : spawn(join(folder, 'shogi-cpu.sh'), { cwd: tmpdir() })
engine.stderr.pipe(process.stderr)
engine.on('error', (error) => {
  throw error
})
const lines = createInterface({ input: engine.stdout })[Symbol.asyncIterator]()
const timer = setTimeout(() => {
  engine.kill()
  throw new Error('返事が遅すぎる')
}, LIMIT_MS)

/** 命令を送り、決まった形の行が返るまで読む */
async function ask(command: string, expected: RegExp): Promise<number> {
  const started = performance.now()
  engine.stdin.write(`${command}\n`)
  for (;;) {
    const { value, done } = await lines.next()
    if (done) throw new Error(`返事の前に終わった: ${command}`)
    if (expected.test(value)) return performance.now() - started
  }
}

const MOVE = /^bestmove ([1-9][a-i][1-9][a-i]\+?|[RBGSNLP]\*[1-9][a-i])$/
await ask('usi', /^usiok$/)
await ask('isready', /^readyok$/)
await ask('position startpos moves 7g7f\ngo btime 0 wtime 0 byoyomi 3000', MOVE)
// 駒落ちの局面・戦法・1 手ごとに足す時間を受け取り、読みを伝えてから手を返すこと
engine.stdin.write('setoption name Style value yagura\n')
await ask(
  'position sfen lnsgkgsnl/9/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1\ngo btime 0 wtime 0 binc 3000 winc 3000',
  /^info depth \d+ nodes \d+ time \d+ score (cp|mate) -?\d+ pv \S+$/
)
await ask('', MOVE)
// 段階 10 は時間制限がなければ長く考える。stop ですぐに返すことを確かめる
engine.stdin.write(
  'setoption name Level value 10\nposition startpos moves 7g7f 3c3d\ngo infinite\n'
)
await new Promise((resolve) => setTimeout(resolve, 300))
const stopMs = await ask('stop', MOVE)
if (stopMs > 1000) throw new Error(`stop の返事が遅い: ${stopMs.toFixed(0)} ミリ秒`)

// 考えている途中で対局が終わり、すぐ次が始まっても、前の対局の手を返さないこと。
// 前の局面は後手番、次の局面は先手番なので、手の動く向きの分かる「指せる手」で見分ける
engine.stdin.write('position startpos moves 7g7f\ngo infinite\ngameover draw\nusinewgame\n')
await ask(
  'position startpos\ngo btime 0 wtime 0 byoyomi 2000',
  /^bestmove [1-9][g-i][1-9][f-h]\+?$/
)

const exited = new Promise((resolve) => engine.on('exit', resolve))
engine.stdin.write('quit\n')
await exited
clearTimeout(timer)
rmSync(base, { recursive: true, force: true })
console.log(`OK（stop から ${stopMs.toFixed(0)} ミリ秒で返事）`)
