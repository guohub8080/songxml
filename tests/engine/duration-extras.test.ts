import { describe, it, expect } from 'vitest'
import { Duration, Tuplet } from '@engine/duration/Duration'

/**
 * Duration 补全测试。
 * 期望值对照 Python 实测（/duration_vals.py）：
 *   d=Duration(1.5): dotGroups==(1,), quarterLengthNoTuplets==1.5,
 *   isComplex==False, ordinal==6, aggregateTupletMultiplier==1.0
 *   三连音 Duration(1/3): quarterLengthNoTuplets==0.5, aggregateTupletMultiplier==2/3
 */
describe('Duration: dotGroups（对照 py: 1.5→(1,)）', () => {
  it('dotted quarter dotGroups', () => {
    expect(new Duration(1.5).dotGroups).toEqual([1])
  })
  it('quarter dotGroups', () => {
    expect(new Duration(1).dotGroups).toEqual([0])
  })
})

describe('Duration: quarterLengthNoTuplets（对照 py）', () => {
  it('无连音时 = quarterLength', () => {
    expect(new Duration(1.5).quarterLengthNoTuplets).toBe(1.5)
  })
  it('显式三连音 eighth 还原 = 0.5（py: 1/3→0.5）', () => {
    // 显式构造三连音 eighth：eighth(0.5) × tuplet(3,2) = 1/3
    const d = new Duration(0.5)
    d.appendTuplet(new Tuplet(3, 2))
    expect(d.quarterLengthNoTuplets).toBeCloseTo(0.5, 5)
  })
})

describe('Duration: isComplex（对照 py: 1.5→False）', () => {
  it('dotted quarter 不复杂', () => {
    expect(new Duration(1.5).isComplex).toBe(false)
  })
})

describe('Duration: aggregateTupletMultiplier（对照 py）', () => {
  it('无连音 → 1.0（py: 1.0）', () => {
    expect(new Duration(1.5).aggregateTupletMultiplier().toNumber()).toBe(1)
  })
  it('显式三连音 → 2/3（py: 2/3）', () => {
    const d = new Duration(0.5)
    d.appendTuplet(new Tuplet(3, 2))
    const m = d.aggregateTupletMultiplier()
    expect(m.toNumber()).toBeCloseTo(2 / 3, 5)
  })
})

describe('Duration: consolidate/splitDotGroups/clear/informClient', () => {
  it('consolidate 不抛错', () => {
    expect(() => new Duration(1.5).consolidate()).not.toThrow()
  })
  it('splitDotGroups 不抛错', () => {
    expect(() => new Duration(1.5).splitDotGroups()).not.toThrow()
  })
  it('clear 清空', () => {
    const d = new Duration(1.5)
    d.clear()
    expect(d.quarterLength.toNumber()).toBe(0)
  })
  it('informClient 不抛错', () => {
    expect(() => new Duration(1).informClient()).not.toThrow()
  })
})

describe('Duration: componentIndexAtQtrPosition/componentStartTime', () => {
  it('componentStartTime 累加', () => {
    const d = new Duration(1.5)  // dotted quarter = [quarter dotted]
    expect(d.componentStartTime(0)).toBe(0)
  })
  it('componentIndexAtQtrPosition', () => {
    const d = new Duration(1.5)
    expect(d.componentIndexAtQtrPosition(0)).toBe(0)
  })
})

describe('Duration: getGraceDuration', () => {
  it('返回 isGrace=true 的 Duration', () => {
    const d = new Duration(1)
    const g = d.getGraceDuration()
    expect(g.isGrace).toBe(true)
  })
})

describe('Duration: addDurationTuple', () => {
  it('添加组件后 quarterLength 增加', () => {
    const d = new Duration(1)
    const before = d.quarterLength.toNumber()
    d.addDurationTuple({ type: 'quarter', dots: 0, quarterLength: 1 } as never)
    expect(d.quarterLength.toNumber()).toBe(before + 1)
  })
})
