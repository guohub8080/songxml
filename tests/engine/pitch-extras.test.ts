import { describe, it, expect } from 'vitest'
import { Pitch } from '@engine/pitch/Pitch'

/**
 * Pitch 补全测试。
 * 期望值对照 Python 实际运行结果（/pitch_verify.py）：
 *   A#3.pitchClassString == 'A'
 *   C4.diatonicNoteNum == 29
 *   A4.getHarmonic(2) == A5
 *   C#3.getAllCommonEnharmonics == ['D-3', 'B##2']
 *   D--3.getAllCommonEnharmonics == ['C3']
 */
describe('Pitch: pitchClassString（对照 py: A#3→A, C4→0, B4→B）', () => {
  it('A#3 → A', () => {
    expect(new Pitch('A#3').pitchClassString).toBe('A')
  })
  it('C4 → 0', () => {
    expect(new Pitch('C4').pitchClassString).toBe('0')
  })
  it('B4 → B', () => {
    expect(new Pitch('B4').pitchClassString).toBe('B')
  })
})

describe('Pitch: diatonicNoteNum（对照 py: C4→29, C#4→29, D-4→30, C1→8, G0→5）', () => {
  it('C4 → 29', () => {
    expect(new Pitch('C4').diatonicNoteNum).toBe(29)
  })
  it('C#4 → 29（忽略临时记号）', () => {
    expect(new Pitch('C#4').diatonicNoteNum).toBe(29)
  })
  it('D-4 → 30', () => {
    expect(new Pitch('D-4').diatonicNoteNum).toBe(30)
  })
  it('C1 → 8', () => {
    expect(new Pitch('C1').diatonicNoteNum).toBe(8)
  })
  it('G0 → 5', () => {
    expect(new Pitch('G0').diatonicNoteNum).toBe(5)
  })
})

describe('Pitch: getCentShiftFromMidi（对照 py: C4→0, A4→0）', () => {
  it('C4 → 0（无微调）', () => {
    expect(new Pitch('C4').getCentShiftFromMidi()).toBe(0)
  })
  it('A4 → 0', () => {
    expect(new Pitch('A4').getCentShiftFromMidi()).toBe(0)
  })
})

describe('Pitch: getHarmonic（对照 py: A4 harmonic 2→A5, 3→E6）', () => {
  it('A4 harmonic 2 → A5（八度）', () => {
    const h = new Pitch('A4').getHarmonic(2)
    expect(h.ps).toBeCloseTo(new Pitch('A5').ps, 1)
  })
  it('A4 harmonic 3 → E6 附近（十二度，简化不含 cents）', () => {
    const h = new Pitch('A4').getHarmonic(3)
    // py: E6(+2c)，简化后 ps ≈ E6
    expect(h.ps).toBeCloseTo(new Pitch('E6').ps, 0)
  })
})

describe('Pitch: getAllCommonEnharmonics（对照 py）', () => {
  it('C#3 → [D-3, B##2]（对照 py 结果）', () => {
    const ehs = new Pitch('C#3').getAllCommonEnharmonics()
    const names = ehs.map(p => p.nameWithOctave)
    expect(names).toContain('D-3')
    expect(names).toContain('B##2')
  })
  it('D--3 → [C3]（对照 py 结果）', () => {
    const ehs = new Pitch('D--3').getAllCommonEnharmonics()
    const names = ehs.map(p => p.nameWithOctave)
    expect(names).toContain('C3')
  })
})

describe('Pitch: informClient', () => {
  it('不抛错', () => {
    expect(() => new Pitch('C4').informClient()).not.toThrow()
  })
})
