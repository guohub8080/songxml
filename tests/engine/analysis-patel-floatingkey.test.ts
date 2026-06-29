import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Measure } from '@engine/stream/measure'
import { nPVI, melodicIntervalVariability } from '@engine/analysis/patel'
import { divide, KeyAnalyzer, FloatingKeyException } from '@engine/analysis/floatingKey'

/**
 * patel + floatingKey 模块测试（对照 analysis.patel / floatingKey 实测）。
 */

describe('patel.nPVI（对照 patel.py:15）', () => {
  it('等长音符 → 0.0（对照 doctest C4 D E F G）', () => {
    const s = new Stream()
    for (const p of ['C4', 'D4', 'E4', 'F4', 'G4']) {
      s.append(new Note(p))
    }
    expect(nPVI(s)).toBeCloseTo(0.0, 5)
  })
  it('交替长短 → 66.6667（对照 doctest C4 D8 C4 D8 C4）', () => {
    const s = new Stream()
    s.append(new Note('C4'))                    // quarter
    s.append(new Note('D4', { duration: 0.5 })) // eighth
    s.append(new Note('C4'))                    // quarter
    s.append(new Note('D4', { duration: 0.5 })) // eighth
    s.append(new Note('C4'))                    // quarter
    expect(nPVI(s)).toBeCloseTo(66.6667, 3)
  })
  it('少于 2 元素 → 0', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(nPVI(s)).toBe(0)
  })
})

describe('patel.melodicIntervalVariability（对照 patel.py:58）', () => {
  it('音程相同 → 0.0（C4 D E F# G# 全大二度）', () => {
    const s = new Stream()
    for (const p of ['C4', 'D4', 'E4', 'F#4', 'G#4']) {
      s.append(new Note(p))
    }
    expect(melodicIntervalVariability(s)).toBeCloseTo(0.0, 5)
  })
  it('音符数 < 3 → 抛 Error（对照 py:93 ValueError）', () => {
    const s = new Stream()
    s.append(new Note('C2'))
    s.append(new Note('D2'))
    expect(() => melodicIntervalVariability(s)).toThrow(/need at least three notes/)
  })
})

describe('floatingKey.divide（对照 floatingKey.py:159）', () => {
  it('divide(4.0, -1) = 2.0', () => {
    expect(divide(4.0, -1)).toBe(2.0)
  })
  it('divide(6.0, 2) = 2.0', () => {
    expect(divide(6.0, 2)).toBe(2.0)
  })
  it('divide(3.0, 0) = 3.0', () => {
    expect(divide(3.0, 0)).toBe(3.0)
  })
})

describe('floatingKey.KeyAnalyzer（对照 floatingKey.py:26）', () => {
  it('无 measure 抛 FloatingKeyException（对照 py:97）', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(() => new KeyAnalyzer(s)).toThrow(FloatingKeyException)
  })
  it('undefined Stream 抛异常（对照 py:84）', () => {
    expect(() => new KeyAnalyzer(undefined)).toThrow(FloatingKeyException)
  })
  it('有 measure → numMeasures > 0', () => {
    const m = new Measure()
    m.append(new Note('C4'))
    const s = new Stream()
    s.append(m)
    const ka = new KeyAnalyzer(s)
    expect(ka.numMeasures).toBeGreaterThanOrEqual(1)
  })
})
