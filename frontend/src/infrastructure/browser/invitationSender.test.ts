import { afterEach, describe, expect, it, vi } from 'vitest'
import { createInvitationSender } from './invitationSender'

const image = new Blob(['png'], { type: 'image/png' })
const setNavigator = (values: Record<string, unknown>) => {
  for (const [name, value] of Object.entries(values))
    Object.defineProperty(navigator, name, { value, configurable: true })
}

describe('招待を渡す窓口', () => {
  afterEach(() => setNavigator({ share: undefined, canShare: undefined }))

  it('共有の画面がない環境では null', () => {
    expect(createInvitationSender().share).toBeNull()
  })

  it('文と一緒に、QR コードの画像を渡す', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    setNavigator({ share, canShare: () => true })
    await createInvitationSender().share!('招待', image)
    const [{ text, files }] = share.mock.calls[0]
    expect(text).toBe('招待')
    expect(files[0]).toMatchObject({ name: 'shogi-invitation.png', type: 'image/png' })
  })

  it('画像を渡せない端末と、画像がまだないときは、文だけを渡す', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    setNavigator({ share, canShare: () => false })
    await createInvitationSender().share!('招待', image)
    await createInvitationSender().share!('招待', null)
    expect(share.mock.calls).toEqual([[{ text: '招待' }], [{ text: '招待' }]])
  })

  it('共有の画面を閉じただけでは、失敗にしない', async () => {
    setNavigator({ share: vi.fn().mockRejectedValue(new DOMException('', 'AbortError')) })
    await expect(createInvitationSender().share!('招待', null)).resolves.toBeUndefined()
  })

  it('画像のコピーを使えない環境では、失敗を返す', async () => {
    setNavigator({ clipboard: undefined })
    await expect(createInvitationSender().copy(image)).rejects.toThrow()
  })
})
