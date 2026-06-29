import { describe, it, expect } from 'vitest'
import { Dynamic } from '@engine/dynamics/Dynamic'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'
import { Voice } from '@engine/stream/Voice'
import { Note } from '@engine/note/Note'
import { Measure } from '@engine/stream/measure'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { Score, Part } from '@engine/stream/Score'

/**
 * 公开 API 对照测试 — 补充验证未系统性对照的模块。
 */

describe('Dynamics', () => {
  const cases: Array<[string, string]> = [
    ['pp', 'pp'], ['p', 'p'], ['mp', 'mp'], ['mf', 'mf'], ['f', 'f'], ['ff', 'ff'],
  ]
  for (const [input, expected] of cases) {
    it(`Dynamic('${input}').value = '${expected}'`, () => {
      const d = new Dynamic(input)
      expect(d.value).toBe(expected)
    })
  }
})

describe('MetronomeMark', () => {
  it('MM(120): number=120, bpm=120', () => {
    const mm = new MetronomeMark({ number: 120 })
    expect(mm.number).toBe(120)
    expect(mm.getQuarterBPM()).toBe(120)
  })
  it('MM(60): number=60, bpm=60', () => {
    const mm = new MetronomeMark({ number: 60 })
    expect(mm.number).toBe(60)
    expect(mm.getQuarterBPM()).toBe(60)
  })
})

describe('Voice', () => {
  it('Voice(id=v1) with Note', () => {
    const v = new Voice('v1')
    v.append(new Note('C4'))
    expect(v.id).toBe('v1')
    expect(v.elements.length).toBe(1)
  })
})

describe('Measure', () => {
  it('Measure(5): number=5, barDuration from 3/4 = 3.0', () => {
    const m = new Measure()
    m.number = 5
    m.timeSignature = new TimeSignature({ beats: 3, beatType: 4 })
    expect(m.number).toBe(5)
    expect(m.barDuration.quarterLength.toNumber()).toBe(3)
  })
})

describe('Score/Part', () => {
  it('Score with 2 Parts', () => {
    const s = new Score({ title: 'Test' })
    s.append(new Part({ id: 'P1' }))
    s.append(new Part({ id: 'P2' }))
    expect(s.parts.length).toBe(2)
    expect(s.parts[0].id).toBe('P1')
    expect(s.parts[1].id).toBe('P2')
  })
  it('Score title', () => {
    const s = new Score({ title: 'My Score' })
    expect(s.title).toBe('My Score')
  })
})
