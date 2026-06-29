import { describe, it, expect } from 'vitest'
import { Duration, DurationTuple, Tuplet, durationTupleFromQuarterLength, durationTupleFromTypeDots, nextLargerType, nextSmallerType, typeToMusicXMLType } from '@engine/duration/Duration'
import { Fraction } from '@engine/common/Fraction'

describe('DurationTuple', () => {
  it('构造', () => {
    const dt = new DurationTuple('quarter', 1, 1.5)
    expect(dt.type).toBe('quarter')
    expect(dt.dots).toBe(1)
    expect(dt.quarterLength.toNumber()).toBe(1.5)
  })
  it('ordinal', () => {
    expect(new DurationTuple('whole', 0, 4).ordinal).toBe(4)
    expect(new DurationTuple('quarter', 0, 1).ordinal).toBe(6)
  })
  it('toString', () => {
    const dt = durationTupleFromTypeDots('quarter', 0)
    expect(dt.toString()).toContain('quarter')
  })
})

describe('durationTupleFromQuarterLength', () => {
  it('1.0 → quarter, 0 dots', () => {
    const dt = durationTupleFromQuarterLength(1.0)
    expect(dt.type).toBe('quarter')
    expect(dt.dots).toBe(0)
  })
  it('1.5 → quarter, 1 dot', () => {
    const dt = durationTupleFromQuarterLength(1.5)
    expect(dt.type).toBe('quarter')
    expect(dt.dots).toBe(1)
  })
  it('3.0 → half, 1 dot', () => {
    const dt = durationTupleFromQuarterLength(3.0)
    expect(dt.type).toBe('half')
    expect(dt.dots).toBe(1)
  })
  it('0.5 → eighth, 0 dots', () => {
    const dt = durationTupleFromQuarterLength(0.5)
    expect(dt.type).toBe('eighth')
    expect(dt.dots).toBe(0)
  })
  it('2.5 → inexpressible', () => {
    const dt = durationTupleFromQuarterLength(2.5)
    expect(dt.type).toBe('inexpressible')
  })
  it('Fraction 1/3 → inexpressible', () => {
    const dt = durationTupleFromQuarterLength(new Fraction(1, 3))
    expect(dt.type).toBe('inexpressible')
  })
})

describe('durationTupleFromTypeDots', () => {
  it('quarter 0 dots → ql=1', () => {
    const dt = durationTupleFromTypeDots('quarter', 0)
    expect(dt.quarterLength.toNumber()).toBe(1.0)
  })
  it('half 2 dots → ql=3.5', () => {
    const dt = durationTupleFromTypeDots('half', 2)
    expect(dt.quarterLength.toNumber()).toBe(3.5)
  })
})

describe('nextLargerType / nextSmallerType', () => {
  it('nextLarger 16th → eighth', () => {
    expect(nextLargerType('16th')).toBe('eighth')
  })
  it('nextLarger whole → breve', () => {
    expect(nextLargerType('whole')).toBe('breve')
  })
  it('nextSmaller quarter → eighth', () => {
    expect(nextSmallerType('quarter')).toBe('eighth')
  })
})

describe('typeToMusicXMLType', () => {
  it('longa → long', () => {
    expect(typeToMusicXMLType('longa')).toBe('long')
  })
  it('quarter → quarter', () => {
    expect(typeToMusicXMLType('quarter')).toBe('quarter')
  })
})

describe('Tuplet', () => {
  it('构造 3:2', () => {
    const t = new Tuplet(3, 2)
    expect(t.numberNotesActual).toBe(3)
    expect(t.numberNotesNormal).toBe(2)
  })
  it('tupletMultiplier 3:2 → 2/3', () => {
    const t = new Tuplet(3, 2)
    const m = t.tupletMultiplier()
    expect(m.toNumber()).toBeCloseTo(2/3)
  })
  it('setDurationType', () => {
    const t = new Tuplet(3, 2)
    t.setDurationType('eighth')
    expect(t.durationActual?.type).toBe('eighth')
  })
  it('ratioString', () => {
    expect(new Tuplet(5, 4).ratioString).toBe('5/4')
  })
  it('frozen 不可修改', () => {
    const t = new Tuplet(3, 2)
    t.frozen = true
    expect(() => { t.tupletActual = [5, 4] }).toThrow()
  })
})

describe('Duration type/dots', () => {
  it('type: quarter', () => {
    expect(new Duration(1).type).toBe('quarter')
  })
  it('type: eighth', () => {
    expect(new Duration(0.5).type).toBe('eighth')
  })
  it('dots: 附点四分 → 1', () => {
    expect(new Duration(1.5).dots).toBe(1)
  })
  it('dots: 附点二分 → 1', () => {
    expect(new Duration(3).dots).toBe(1)
  })
  it('dots: 双附点二分 → 2', () => {
    expect(new Duration(3.5).dots).toBe(2)
  })
  it('type setter', () => {
    const d = new Duration(1)
    d.type = 'half'
    expect(d.quarterLength.toNumber()).toBe(2)
    expect(d.type).toBe('half')
  })
  it('dots setter', () => {
    const d = new Duration(1)
    d.dots = 1
    expect(d.quarterLength.toNumber()).toBe(1.5)
  })
})

describe('Duration quarterLength', () => {
  it('构造', () => {
    expect(new Duration(2).quarterLength.toNumber()).toBe(2)
  })
  it('元组 [1,3]', () => {
    expect(new Duration([1, 3]).quarterLength.toNumber()).toBeCloseTo(1/3)
  })
  it('setter', () => {
    const d = new Duration(1)
    d.quarterLength = 0.5
    expect(d.type).toBe('eighth')
  })
})

describe('Duration divisions', () => {
  it('quarter → 10080', () => {
    expect(new Duration(1).divisions).toBe(10080)
  })
  it('三连八分 [1,3] → 3360', () => {
    expect(new Duration([1, 3]).divisions).toBe(3360)
  })
})

describe('Duration tuplets', () => {
  it('appendTuplet', () => {
    const d = new Duration(0.5) // eighth
    const t = new Tuplet(3, 2, 'eighth')
    d.appendTuplet(t)
    expect(d.tuplets.length).toBe(1)
    expect(d.quarterLength.toNumber()).toBeCloseTo(1/3)
  })
})

describe('Duration fullName', () => {
  it('quarter', () => {
    expect(new Duration(1).fullName).toContain('quarter')
  })
  it('dotted half', () => {
    expect(new Duration(3).fullName).toContain('half')
  })
})
