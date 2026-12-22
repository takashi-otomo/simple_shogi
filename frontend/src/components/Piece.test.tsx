import { render, screen } from '@testing-library/react'
import type { Piece as PieceData, PieceType, Player } from '../domain/shogi/types'
import { Piece } from './Piece'

const make = (type: PieceType, owner: Player = 'sente', promoted = false): PieceData => ({
  type,
  owner,
  promoted
})

describe('Piece', () => {
  it.each<[PieceType, boolean, string, string]>([
    ['king', false, '王', '王'],
    ['rook', false, '飛', '飛'],
    ['bishop', false, '角', '角'],
    ['gold', false, '金', '金'],
    ['silver', false, '銀', '銀'],
    ['knight', false, '桂', '桂'],
    ['lance', false, '香', '香'],
    ['pawn', false, '歩', '歩'],
    ['rook', true, '龍', '龍'],
    ['bishop', true, '馬', '馬'],
    ['silver', true, '全', '成銀'],
    ['knight', true, '圭', '成桂'],
    ['lance', true, '杏', '成香'],
    ['pawn', true, 'と', 'と']
  ])('%s（成り: %s）は「%s」を表示する', (type, promoted, char, name) => {
    render(<Piece piece={make(type, 'sente', promoted)} />)
    const img = screen.getByRole('img', { name: `先手の${name}` })
    expect(img.textContent).toBe(char)
  })

  it('後手の王将は「玉」と表示し、アクセシブル名は「後手の玉」', () => {
    render(<Piece piece={make('king', 'gote')} />)
    expect(screen.getByRole('img', { name: '後手の玉' }).textContent).toBe('玉')
  })

  it('後手の成り駒のアクセシブル名は「後手の馬」', () => {
    render(<Piece piece={make('bishop', 'gote', true)} />)
    expect(screen.getByRole('img', { name: '後手の馬' })).toBeInTheDocument()
  })

  it.each<[Player, boolean]>([
    ['sente', false],
    ['gote', false],
    ['sente', true],
    ['gote', true]
  ])('data-owner=%s、data-promoted=%s を持つ', (owner, promoted) => {
    render(<Piece piece={make('pawn', owner, promoted)} />)
    const img = screen.getByRole('img')
    expect(img).toHaveAttribute('data-owner', owner)
    expect(img).toHaveAttribute('data-promoted', String(promoted))
  })

  it.each(['board', 'stand'] as const)('size="%s" でも字と名前は変わらない', (size) => {
    render(<Piece piece={make('gold')} size={size} />)
    expect(screen.getByRole('img', { name: '先手の金' }).textContent).toBe('金')
  })
})
