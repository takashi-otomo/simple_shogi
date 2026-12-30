/** 遠くまで読む探索を速く動かす WebAssembly を用意する。作り方は wasm/build.sh */
import { createDeepKernel, setDeepKernel, type KernelExports } from '../../domain/cpu/deep/kernel'

/** 取ってくるのを諦めるまでの時間 */
const TIMEOUT_MS = 5_000

/** 組み立て済みの WebAssembly を、読みに組み込む */
export function installDeepKernel(module: WebAssembly.Module): void {
  setDeepKernel(
    createDeepKernel((isTimeUp) => {
      const imports = { env: { is_time_up: isTimeUp } }
      return new WebAssembly.Instance(module, imports).exports as unknown as KernelExports
    })
  )
}

/**
 * WebAssembly を取ってきて組み込む。使えない端末や、取ってこられないときは何もしない
 * （同じ手を、TypeScript の版でゆっくり読む）
 */
export async function loadDeepKernel(): Promise<void> {
  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS)
    const response = await fetch(new URL('./deepSearch.wasm', import.meta.url), { signal })
    if (!response.ok) return
    installDeepKernel(await WebAssembly.compile(await response.arrayBuffer()))
  } catch {
    // TypeScript の版で動く
  }
}
