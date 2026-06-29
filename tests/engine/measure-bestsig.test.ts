import { describe, it, expect } from 'vitest'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'

/**
 * Measure.bestTimeSignature 测试。期望值 实测（/ref_meter_final.py）：
 *   2q→2/4, 3q→3/4, 4q→4/4, 5q→5/4, 6q→3/2, 7q→7/4, 8q→8/4, 12q→12/4, 9q→9/4
 */

function measureWith(notes: Note[]): Measure {
  const m = new Measure()
  for (const n of notes) m.append(n)
  return m
}

describe('Measure.bestTimeSignature', () => {
  const cases: Array<[number, string]> = [
    [2, '2/4'], [3, '3/4'], [4, '4/4'], [5, '5/4'],
    [6, '3/2'], [7, '7/4'], [8, '8/4'], [9, '9/4'], [12, '12/4'],
  ]
  for (const [qcount, expected] of cases) {
    it(`${qcount} 个四分音符 → ${expected}`, () => {
      const notes: Note[] = []
      for (let i = 0; i < qcount; i++) notes.push(new Note('C4', { duration: 1 }))
      const ts = measureWith(notes).bestTimeSignature()
      expect(`${ts.beats}/${ts.beatType}`).toBe(expected)
    })
  }

  it('空小节 → 4/4（默认）', () => {
    const ts = new Measure().bestTimeSignature()
    expect(`${ts.beats}/${ts.beatType}`).toBe('4/4')
  })

  it('全二分音符：2 halves=4q → 4/4', () => {
    const m = measureWith([new Note('C4', { duration: 2 }), new Note('D4', { duration: 2 })])
    const ts = m.bestTimeSignature()
    expect(`${ts.beats}/${ts.beatType}`).toBe('4/4')
  })

  it('6 个八分音符 → 3/4（八分偏移密集但能均分）', () => {
    const notes: Note[] = []
    for (let i = 0; i < 6; i++) notes.push(new Note('C4', { duration: 0.5 }))
    const ts = measureWith(notes).bestTimeSignature()
    // py: 6 eighths → 3/4
    expect(`${ts.beats}/${ts.beatType}`).toBe('3/4')
  })
})
