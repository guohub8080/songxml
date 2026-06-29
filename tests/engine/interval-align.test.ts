import { describe, it, expect } from 'vitest'
import { Interval } from '@engine/interval/Interval'
import { Pitch } from '@engine/pitch/Pitch'

/**
 * Interval 对照验证。
 * 所有期望值来自 Python 实测。
 */

describe('Interval', () => {
  describe('字符串构造', () => {
    const cases: Array<[string, number, number, string, string, string]> = [
      // spec, semitones, direction, niceName, directedName, simpleName
      ['M3', 4, 1, 'Major Third', 'M3', 'M3'],
      ['m3', 3, 1, 'Minor Third', 'm3', 'm3'],
      ['P5', 7, 1, 'Perfect Fifth', 'P5', 'P5'],
      ['P8', 12, 1, 'Perfect Octave', 'P8', 'P1'],
      ['A4', 6, 1, 'Augmented Fourth', 'A4', 'A4'],
      ['d5', 6, 1, 'Diminished Fifth', 'd5', 'd5'],
      ['M7', 11, 1, 'Major Seventh', 'M7', 'M7'],
      ['m2', 1, 1, 'Minor Second', 'm2', 'm2'],
      ['P1', 0, 0, 'Perfect Unison', 'P1', 'P1'],
    ]
    for (const [spec, semis, dir, nice, dName, sName] of cases) {
      it(`'${spec}': semitones=${semis}, dir=${dir}, nice='${nice}'`, () => {
        const iv = new Interval(spec)
        expect(iv.semitones).toBe(semis)
        expect(iv.direction).toBe(dir)
        expect(iv.niceName).toBe(nice)
        expect(iv.directedName).toBe(dName)
        expect(iv.simpleName).toBe(sName)
      })
    }
  })

  describe('下行音程', () => {
    it("'-M3': semitones=-4, direction=-1", () => {
      const iv = new Interval('-M3')
      expect(iv.semitones).toBe(-4)
      expect(iv.direction).toBe(-1)
      expect(iv.niceName).toBe('Major Third')
      expect(iv.directedName).toBe('M-3')
    })
  })

  describe('Pitch 构造', () => {
    const cases: Array<[string, string, number, string, string]> = [
      // p1, p2, semitones, niceName, directedName
      ['C4', 'E4', 4, 'Major Third', 'M3'],
      ['C4', 'Eb4', 3, 'Minor Third', 'm3'],
      ['C4', 'G4', 7, 'Perfect Fifth', 'P5'],
      ['C4', 'C5', 12, 'Perfect Octave', 'P8'],
    ]
    for (const [p1, p2, semis, nice, dName] of cases) {
      it(`${p1} → ${p2}: semitones=${semis}, nice='${nice}'`, () => {
        const iv = new Interval(new Pitch(p1), new Pitch(p2))
        expect(iv.semitones).toBe(semis)
        expect(iv.niceName).toBe(nice)
        expect(iv.directedName).toBe(dName)
      })
    }
  })

  describe('transposePitch', () => {
    const cases: Array<[string, string, string]> = [
      // interval spec, from pitch, expected result
      ['M3', 'C4', 'E4'],
      ['P5', 'C4', 'G4'],
      ['m3', 'C4', 'E-4'],
      ['P8', 'C4', 'C5'],
    ]
    for (const [spec, from, expected] of cases) {
      it(`${spec} from ${from} = ${expected}`, () => {
        const iv = new Interval(spec)
        const result = iv.transposePitch(new Pitch(from))
        expect(result.nameWithOctave).toBe(expected)
      })
    }
  })

  describe('complement', () => {
    const cases: Array<[string, string]> = [
      ['M3', 'm6'],
      ['P5', 'P4'],
      ['m3', 'M6'],
      ['P8', 'P1'],
    ]
    for (const [spec, expected] of cases) {
      it(`${spec} complement = ${expected}`, () => {
        const iv = new Interval(spec)
        expect(iv.complement.directedName).toBe(expected)
      })
    }
  })

  describe('intervalClass + cents', () => {
    it('M3: ic=4, cents=400', () => {
      const iv = new Interval('M3')
      expect(iv.intervalClass).toBe(4)
      expect(iv.cents).toBe(400)
    })
    it('A4: ic=6, cents=600', () => {
      const iv = new Interval('A4')
      expect(iv.intervalClass).toBe(6)
      expect(iv.cents).toBe(600)
    })
    it('P5: ic=5, cents=700', () => {
      const iv = new Interval('P5')
      expect(iv.intervalClass).toBe(5)
      expect(iv.cents).toBe(700)
    })
  })

  describe('reverse', () => {
    it('M3 reverse = M-3', () => {
      const iv = new Interval('M3')
      expect(iv.reverse().directedName).toBe('M-3')
    })
  })
})
