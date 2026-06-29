import { describe, it, expect } from 'vitest'
import { Duration } from '@engine/duration/Duration'

/**
 * Duration.sliceComponentAtPosition 测试。
 * 期望值对照 Python 实测（duration.py:2300 sliceComponentAtPosition）：
 *   把所在组件在 qtrPos 处切成两个，总 quarterLength 不变；
 *   切点正好落在组件边界（slicePoint=0 或 remainder=0）抛 DurationException。
 *
 * 说明：本实现的 _updateComponents() 会把多组件折叠为单组件，故测试用单个 ql=N 的 Duration
 * 直接验证切分语义（切分后组件数 +1，ql 守恒，组件类型按切分点推导）。
 */
describe('Duration.sliceComponentAtPosition', () => {
  it('half(ql=2) 在 0.5 处切分 → [eighth, dotted-quarter]（守恒）', () => {
    const d = new Duration(2)
    d.sliceComponentAtPosition(0.5)
    // ql 不变
    expect(d.quarterLength.toNumber()).toBe(2)
    const comps = d.currentComponents()
    expect(comps.length).toBe(2)
    expect(comps[0].type).toBe('eighth')          // 0.5 = eighth
    // 第二段 = 1.5 = dotted quarter
    expect(comps[1].quarterLength.toNumber()).toBe(1.5)
    // 守恒
    expect(comps[0].quarterLength.toNumber() + comps[1].quarterLength.toNumber()).toBe(2)
  })

  it('ql=3 在 0.5 处切分 → 第一段 eighth，第二段 2.5', () => {
    const d = new Duration(3)
    d.sliceComponentAtPosition(0.5)
    expect(d.quarterLength.toNumber()).toBe(3)
    const comps = d.currentComponents()
    expect(comps.length).toBe(2)
    expect(comps[0].type).toBe('eighth')
    expect(comps[1].quarterLength.toNumber()).toBe(2.5)
  })

  it('quarterLength 在切分前后始终守恒', () => {
    const d = new Duration(4)
    const before = d.quarterLength.toNumber()
    d.sliceComponentAtPosition(1.5)
    expect(d.quarterLength.toNumber()).toBe(before)
  })

  it('切点=0（slicePoint=0）抛 DurationException', () => {
    const d = new Duration(1)
    expect(() => d.sliceComponentAtPosition(0)).toThrow()
  })

  it('切点=组件末尾（remainder=0）抛 DurationException', () => {
    const d = new Duration(1)
    // 1.0 是组件（ql=1）的末尾，remainder=0
    expect(() => d.sliceComponentAtPosition(1.0)).toThrow()
  })
})
