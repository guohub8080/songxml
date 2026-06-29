import { describe, it, expect } from 'vitest'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { TimeSignature } from '@engine/meter/TimeSignature'

/**
 * Measure 补全方法测试（对照 Python 实测）：
 *
 * barDuration（py: 从 timeSignature 推导）
 * barDurationProportion（py: 0.0=空, 1.0=满）
 * bestTimeSignature（py: 自动推断）
 * measureNumberWithSuffix（py: '4a'）
 * padAsAnacrusis（py: 设 paddingLeft）
 */
describe('Measure.barDuration', () => {
  it('从 timeSignature 推导', () => {
    const m = new Measure(); m.number = 1
    m.timeSignature = new TimeSignature({ beats: 3, beatType: 4 })
    expect(m.barDuration.quarterLength.toNumber()).toBe(3)
  })
  it('无 timeSignature 默认 4', () => {
    const m = new Measure()
    expect(m.barDuration.quarterLength.toNumber()).toBe(4)
  })
})

describe('Measure.barDurationProportion', () => {
  it('空 measure → 0', () => {
    const m = new Measure(); m.number = 1
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    expect(m.barDurationProportion).toBe(0)
  })
  it('满 measure → 1', () => {
    const m = new Measure(); m.number = 1
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    m.append(new Note('C4', { duration: 4 }))
    expect(m.barDurationProportion).toBe(1)
  })
  it('半满 → 0.5', () => {
    const m = new Measure(); m.number = 1
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    m.append(new Note('C4', { duration: 2 }))
    expect(m.barDurationProportion).toBe(0.5)
  })
})

describe('Measure.bestTimeSignature', () => {
  it('返回 TimeSignature', () => {
    const m = new Measure()
    const ts = m.bestTimeSignature()
    expect(ts).toBeDefined()
    expect(ts.beats).toBe(4)
    expect(ts.beatType).toBe(4)
  })
})

describe('Measure.measureNumberWithSuffix', () => {
  it('无后缀', () => {
    const m = new Measure(); m.number = 5
    expect(m.measureNumberWithSuffix).toBe('5')
  })
  it('有后缀', () => {
    const m = new Measure(); m.number = 5; m.numberSuffix = 'a'
    expect(m.measureNumberWithSuffix).toBe('5a')
  })
})

describe('Measure.padAsAnacrusis', () => {
  it('设 paddingLeft', () => {
    const m = new Measure(); m.number = 1
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    m.append(new Note('C4', { duration: 1 }))  // 只用了 1/4 拍
    m.padAsAnacrusis()
    expect(m.paddingLeft).toBe(3)  // 4 - 1 = 3
  })
  it('满 measure 不设', () => {
    const m = new Measure(); m.number = 1
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    m.append(new Note('C4', { duration: 4 }))
    m.padAsAnacrusis()
    expect(m.paddingLeft).toBe(0)
  })
})
