/** Node で動かす道具とテストで、読みを WebAssembly の版に替える */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { installDeepKernel } from '../../src/infrastructure/cpu/deepKernel'

const FILE = join(import.meta.dirname, '../../src/infrastructure/cpu/deepSearch.wasm')

export const installKernelFromFile = (): void =>
  installDeepKernel(new WebAssembly.Module(readFileSync(FILE)))
