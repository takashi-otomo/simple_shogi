/** 検査のテスト用の context を作る（テストと事例のテストで共有する） */
import { layoutAnnotations, type AnnotationItem } from '../annotation-layout'
import type { CheckContext, TargetMeasure, TextBox } from './types'

export const VIEWPORT = { width: 1440, height: 900 }

export const box = (
  x: number,
  y: number,
  width: number,
  height: number,
  label: number
): AnnotationItem => ({ x, y, width, height, label })

export const text = (
  value: string,
  left: number,
  top: number,
  right: number,
  bottom: number
): TextBox => ({ text: value, left, top, right, bottom })

/** 問題のない対象の測定値 */
export const target = (label: number, overrides: Partial<TargetMeasure> = {}): TargetMeasure => ({
  label,
  name: '投了',
  centerInside: true,
  width: 120,
  height: 40,
  textColor: 'rgb(17, 24, 39)',
  backgroundColor: 'rgb(255, 255, 255)',
  ...overrides
})

export function makeContext(
  items: AnnotationItem[],
  options: {
    texts?: TextBox[]
    targets?: TargetMeasure[]
    adjust?: CheckContext['adjust']
    change?: CheckContext['change']
    /** 配置を直接指定する（既定は文字を避けずに自動配置したもの） */
    layout?: CheckContext['layout']
  } = {}
): CheckContext {
  const texts = options.texts ?? []
  return {
    shotId: 'test-shot',
    viewport: VIEWPORT,
    items,
    layout: options.layout ?? layoutAnnotations(items, VIEWPORT),
    texts,
    targets: options.targets ?? items.map((item) => target(item.label)),
    adjust: options.adjust ?? { stale: [], unneeded: [] },
    change: options.change
  }
}
