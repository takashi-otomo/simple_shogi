import { describe, expect, it } from 'vitest'
import { LAUNCHER } from './launchers'

describe('起動用のファイル', () => {
  it('改行は LF で、Homebrew の Node.js も探す', () => {
    expect(LAUNCHER).toMatch(/^#!\/bin\/sh\n/)
    expect(LAUNCHER).not.toContain('\r')
    expect(LAUNCHER).toContain('/opt/homebrew/bin')
  })
})
