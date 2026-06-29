import { describe, it, expect } from 'vitest'
import { MeterSequence, MeterTerminal, MeterException } from '@engine/meter/core'

/**
 * MeterSequence 行为验证，对齐 meter/core.py 的 docstring 示例。
 */
describe('MeterTerminal', () => {
  it('slashNotation → quarterLength', () => {
    expect(new MeterTerminal('2/4').quarterLength).toBe(2.0)
    expect(new MeterTerminal('3/8').quarterLength).toBe(1.5)
    expect(new MeterTerminal('5/2').quarterLength).toBe(10.0)
  })

  it('numerator/denominator setter', () => {
    const a = new MeterTerminal('2/4')
    expect(a.numerator).toBe(2)
    a.numerator = 11
    expect(a.quarterLength).toBe(11.0)
    a.denominator = 8
    expect(a.quarterLength).toBe(5.5)
  })

  it('bad denominator throws', () => {
    expect(() => { new MeterTerminal('2/4').denominator = 7 }).toThrow(MeterException)
  })

  it('ratioEqual', () => {
    const a = new MeterTerminal('3/4')
    expect(a.ratioEqual(new MeterTerminal('3/4'))).toBe(true)
    expect(a.ratioEqual(new MeterTerminal('6/4'))).toBe(false)
    expect(a.ratioEqual(new MeterTerminal('2/4'))).toBe(false)
  })

  it('subdivideByCount', () => {
    const b = new MeterTerminal('3/4').subdivideByCount(3)
    expect(b.toString()).toBe('{1/4+1/4+1/4}')
    expect(b.length).toBe(3)
  })

  it('subdivideByCount uneven 5/8→2', () => {
    const b = new MeterTerminal('5/8').subdivideByCount(2)
    expect(b.toString()).toBe('{2/8+3/8}')
  })

  it('depth', () => {
    expect(new MeterTerminal('2/4').depth).toBe(1)
  })
})

describe('MeterSequence load + partition', () => {
  it('load 4/4 with partition 4', () => {
    const a = new MeterSequence()
    a.load('4/4', 4)
    expect(a.toString()).toBe('{1/4+1/4+1/4+1/4}')
  })

  it('load 4/4 with partition 2', () => {
    const a = new MeterSequence()
    a.load('4/4', 2)
    expect(a.toString()).toBe('{1/2+1/2}')
  })

  it('load 5/8 with partition 2', () => {
    const a = new MeterSequence()
    a.load('5/8', 2)
    expect(a.toString()).toBe('{2/8+3/8}')
  })

  it('load 5/8+4/4', () => {
    const a = new MeterSequence()
    a.load('5/8+4/4')
    expect(a.toString()).toBe('{5/8+4/4}')
  })

  it('partition 13/8 by 13', () => {
    const b = new MeterSequence('13/8')
    b.partition(13)
    expect(b.length).toBe(13)
  })

  it('partition 3/128 by 2 throws without loadDefault', () => {
    const c = new MeterSequence('3/128')
    expect(() => c.partition(2, false)).toThrow(MeterException)
  })

  it('partition 3/128 by 2 with loadDefault → 3', () => {
    const c = new MeterSequence('3/128')
    c.partition(2, true)
    expect(c.length).toBe(3)
    expect(c.toString()).toBe('{1/128+1/128+1/128}')
  })

  it('partitionByList [1,1,1,1]', () => {
    const a = new MeterSequence('4/4')
    a.partitionByList([1, 1, 1, 1])
    expect(a.toString()).toBe('{1/4+1/4+1/4+1/4}')
  })

  it('partitionByList [1,1] → 1/2+1/2', () => {
    const a = new MeterSequence('4/4')
    a.partitionByList([1, 1])
    expect(a.toString()).toBe('{1/2+1/2}')
  })

  it('partitionByList strings', () => {
    const a = new MeterSequence('4/4')
    a.partitionByList(['3/4', '1/8', '1/8'])
    expect(a.toString()).toBe('{3/4+1/8+1/8}')
  })

  it('subdividePartitionsEqual(2)', () => {
    const ms = new MeterSequence('2/4')
    ms.partition(2)
    ms.subdividePartitionsEqual(2)
    expect(ms.toString()).toBe('{{1/8+1/8}+{1/8+1/8}}')
  })

  it('setitem subdivide', () => {
    const b = new MeterSequence('4/4', 4)
    b.set(1, b.get(1).subdivide(2))
    expect(b.toString()).toBe('{1/4+{1/8+1/8}+1/4+1/4}')
  })
})

describe('MeterSequence getLevel', () => {
  it('4/4 nested levels', () => {
    const b = new MeterSequence('4/4', 4)
    b.set(1, b.get(1).subdivide(2))
    b.set(3, b.get(3).subdivide(2))
    b.get(3).set(0, b.get(3).get(0).subdivide(2))
    expect(b.toString()).toBe('{1/4+{1/8+1/8}+1/4+{{1/16+1/16}+1/8}}')
    expect(b.getLevelList(0).map(m => m.toString()).join('+')).toBe('1/4+1/4+1/4+1/4')
    expect(b.getLevelList(1).map(m => m.toString()).join('+')).toBe('1/4+1/8+1/8+1/4+1/8+1/8')
    expect(b.getLevelList(2).map(m => m.toString()).join('+')).toBe('1/4+1/8+1/8+1/4+1/16+1/16+1/8')
  })
})

describe('MeterSequence offsetToSpan / offsetToIndex', () => {
  it('3/4 partitioned 3 → offsetToSpan', () => {
    const a = new MeterSequence('3/4', 3)
    expect(toNum(a.offsetToSpan(0.5)[0])).toBe(0)
    expect(toNum(a.offsetToSpan(0.5)[1])).toBe(1.0)
    expect(toNum(a.offsetToSpan(1.5)[0])).toBe(1.0)
    expect(toNum(a.offsetToSpan(1.5)[1])).toBe(2.0)
  })

  it('4/4 → offsetToIndex', () => {
    const a = new MeterSequence('4/4')
    expect(a.offsetToIndex(0.5)).toBe(0)
    expect(a.offsetToIndex(3.5)).toBe(0)
    a.partition(4)
    expect(a.offsetToIndex(0.5)).toBe(0)
    expect(a.offsetToIndex(3.5)).toBe(3)
  })

  it('offsetToIndex [1,2,1]', () => {
    const a = new MeterSequence('4/4')
    a.partition([1, 2, 1])
    expect(a.offsetToIndex(2.9)).toBe(1)
  })

  it('offsetToIndex out of range throws', () => {
    const a = new MeterSequence('4/4')
    expect(() => a.offsetToIndex(5.0)).toThrow(MeterException)
    expect(() => a.offsetToIndex(-0.5)).toThrow(MeterException)
  })
})

function toNum(x: number | { toNumber(): number }): number {
  return typeof x === 'number' ? x : x.toNumber()
}
