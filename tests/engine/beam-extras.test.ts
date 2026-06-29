import { describe, it, expect } from 'vitest'
import { Beam, Beams } from '@engine/beam/Beam'

/**
 * Beam/Beams 补全测试。
 * 期望值对照 Python 实测（/beam_verify.py）：
 *   append('start') → [(start,1)]; append('stop') → [(start,1),(stop,2)]
 *   fill(2,'start') → [(start,1),(start,2)]
 *   getNumbers → [1,2]; getTypeByNumber(1) → 'start'
 *   setByNumber(1,'continue') → getTypeByNumber(1) → 'continue'
 *   Beam('start','right',1)==Beam('start','right',1) → True
 *   Beams==Beams → True
 */
describe('Beams: append 字符串快捷（对照 py）', () => {
  it("append('start') → [(start,1)]", () => {
    const bs = new Beams()
    bs.append('start')
    expect(bs.beamsList.map(b => [b.type, b.number])).toEqual([['start', 1]])
  })
  it("append('start') 然后 append('stop') → [(start,1),(stop,2)]", () => {
    const bs = new Beams()
    bs.append('start')
    bs.append('stop')
    expect(bs.beamsList.map(b => [b.type, b.number])).toEqual([['start', 1], ['stop', 2]])
  })
  it('append(Beam 对象) 也工作', () => {
    const bs = new Beams()
    bs.append(new Beam('start', undefined, 1))
    expect(bs.length).toBe(1)
  })
})

describe('Beams: fill level（对照 py: fill(2,start)→[(start,1),(start,2)]）', () => {
  it('fill(2, start)', () => {
    const bs = new Beams()
    bs.fill(2, 'start')
    expect(bs.beamsList.map(b => [b.type, b.number])).toEqual([['start', 1], ['start', 2]])
  })
})

describe('Beams: getNumbers/getTypeByNumber/setByNumber（对照 py）', () => {
  it('getNumbers → [1,2]', () => {
    const bs = new Beams()
    bs.append('start')
    bs.append('stop')
    expect(bs.getNumbers()).toEqual([1, 2])
  })
  it("getTypeByNumber(1) → 'start'", () => {
    const bs = new Beams()
    bs.append('start')
    bs.append('stop')
    expect(bs.getTypeByNumber(1)).toBe('start')
  })
  it("setByNumber(1, 'continue') 后 getTypeByNumber(1) → 'continue'", () => {
    const bs = new Beams()
    bs.append('start')
    bs.append('stop')
    bs.setByNumber(1, 'continue')
    expect(bs.getTypeByNumber(1)).toBe('continue')
  })
})

describe('Beam/Beams: equals（对照 py）', () => {
  it("Beam('start','right',1)==Beam('start','right',1) → true", () => {
    expect(new Beam('start', 'right', 1).equals(new Beam('start', 'right', 1))).toBe(true)
  })
  it("Beam('start')!=Beam('stop') → false", () => {
    expect(new Beam('start', 'right', 1).equals(new Beam('stop', 'right', 1))).toBe(false)
  })
  it('Beams==Beams（beamsList 相同）→ true', () => {
    const a = new Beams(); a.append('start')
    const b = new Beams(); b.append('start')
    expect(a.equals(b)).toBe(true)
  })
})
