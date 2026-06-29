import { describe, it, expect } from 'vitest'
import { Pitch } from '@engine/pitch/Pitch'

/**
 * Pitch 泛音/移调测试。期望值对照 Python 实测（/ref_pitch_meter2.py 等）：
 *   C5.harmonicFromFundamental('C4') → (2, -0.0)
 *   G5.harmonicFromFundamental('C4') → (3, 2.0)
 *   C6.harmonicFromFundamental('C4') → (4, -0.0)
 *   E6.harmonicFromFundamental('C4') → (5, -14.0)  [Python 输出 -14.000000000000002，取整比对]
 *   G4.harmonicFromFundamental('C4') → (2, 500.0)
 *   G4.harmonicString('c3') → '3rdH(-2c)/C3'
 *   C4.harmonicString('c3') → '2ndH/C3'
 * transpose:
 *   G5.transposeBelowTarget(C#4) → G3 ; C4.below(C4)→C4 ; A5.below(E5)→A4
 *   D2.transposeAboveTarget(E4) → D5 ; C4.above(C4)→C4 ; A2.above(E3)→A3
 */

describe('Pitch.harmonicFromFundamental', () => {
  const cases: Array<[string, string, [number, number]]> = [
    ['C5', 'C4', [2, 0]],
    ['G5', 'C4', [3, 2]],
    ['C6', 'C4', [4, 0]],
    ['E6', 'C4', [5, -14]],
    ['G4', 'C4', [2, 500]],
  ]
  for (const [h, f, [expN, expC]] of cases) {
    it(`${h}.harmonicFromFundamental('${f}') → (${expN}, ${expC})`, () => {
      const r = new Pitch(h).harmonicFromFundamental(f)
      expect(r[0]).toBe(expN)
      expect(r[1]).toBeCloseTo(expC, 5)
    })
  }

  it('不高于 fundamental 时抛异常', () => {
    expect(() => new Pitch('C4').harmonicFromFundamental('C4')).toThrow()
    expect(() => new Pitch('G4').harmonicFromFundamental('C5')).toThrow()
  })
})

describe('Pitch.harmonicString', () => {
  it("G4.harmonicString('c3') → '3rdH(-2c)/C3'", () => {
    expect(new Pitch('G4').harmonicString('c3')).toBe('3rdH(-2c)/C3')
  })
  it("C4.harmonicString('c3') → '2ndH/C3'", () => {
    expect(new Pitch('C4').harmonicString('c3')).toBe('2ndH/C3')
  })
  it("C5.harmonicString('C4') → '2ndH/C4'", () => {
    expect(new Pitch('C5').harmonicString('C4')).toBe('2ndH/C4')
  })
  it("E6.harmonicString('C4') → '5thH(+14c)/C4'", () => {
    // E6 是第5泛音，偏低14c，故建议 +14c 偏移
    expect(new Pitch('E6').harmonicString('C4')).toBe('5thH(+14c)/C4')
  })
  it("B-5.harmonicString('C3') → '7thH(+31c)/C3'", () => {
    expect(new Pitch('B-5').harmonicString('C3')).toBe('7thH(+31c)/C3')
  })
  it("D6.harmonicString('C4') → '5thH(-186c)/C4'", () => {
    expect(new Pitch('D6').harmonicString('C4')).toBe('5thH(-186c)/C4')
  })
  it('无 fundamental 且未设置本音 fundamental 时抛异常', () => {
    expect(() => new Pitch('C5').harmonicString()).toThrow()
  })
})

describe('Pitch.transposeBelowTarget', () => {
  it('G5.below(C#4) → G3', () => {
    const r = new Pitch('G5').transposeBelowTarget(new Pitch('C#4'))
    expect(r!.nameWithOctave).toBe('G3')
  })
  it('已在下方不变：G#3.below(C#6) → G#3', () => {
    const r = new Pitch('G#3').transposeBelowTarget(new Pitch('C#6'))
    expect(r!.nameWithOctave).toBe('G#3')
  })
  it('相等不变：C4.below(C4) → C4', () => {
    const r = new Pitch('C4').transposeBelowTarget(new Pitch('C4'))
    expect(r!.nameWithOctave).toBe('C4')
  })
  it('minimize 上移到最近八度：G#2.below(F#8, minimize) → G#7', () => {
    const r = new Pitch('G#2').transposeBelowTarget(new Pitch('F#8'), true)
    expect(r!.nameWithOctave).toBe('G#7')
  })
  it('A5.below(E5) → A4', () => {
    const r = new Pitch('A5').transposeBelowTarget(new Pitch('E5'))
    expect(r!.nameWithOctave).toBe('A4')
  })
})

describe('Pitch.transposeAboveTarget', () => {
  it('D2.above(E4) → D5', () => {
    const r = new Pitch('D2').transposeAboveTarget(new Pitch('E4'))
    expect(r!.nameWithOctave).toBe('D5')
  })
  it('相等：D2.above(D8) → D8', () => {
    const r = new Pitch('D2').transposeAboveTarget(new Pitch('D8'))
    expect(r!.nameWithOctave).toBe('D8')
  })
  it('已在上不变：D7.above(E2) → D7', () => {
    const r = new Pitch('D7').transposeAboveTarget(new Pitch('E2'))
    expect(r!.nameWithOctave).toBe('D7')
  })
  it('minimize 下移到最近八度：D#8.above(D2, minimize) → D#2', () => {
    const r = new Pitch('D#8').transposeAboveTarget(new Pitch('D2'), true)
    expect(r!.nameWithOctave).toBe('D#2')
  })
  it('octaveless source 抛异常', () => {
    expect(() => new Pitch('D').transposeAboveTarget(new Pitch('E2'))).toThrow()
  })
})

describe('Pitch.fundamental / groups', () => {
  it('fundamental 默认 undefined，可读写', () => {
    const p = new Pitch('C5')
    expect(p.fundamental).toBeUndefined()
    p.fundamental = new Pitch('C4')
    expect(p.fundamental?.nameWithOctave).toBe('C4')
    // 设置后 harmonicString() 可用
    expect(p.harmonicString()).toBe('2ndH/C4')
  })
  it('groups 默认空数组', () => {
    expect(new Pitch('C4').groups).toEqual([])
  })
})
