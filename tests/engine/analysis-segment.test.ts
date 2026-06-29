import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { TrebleClef } from '@engine/clef/Clef'
import { Segmenter } from '@engine/analysis/segmentByRests'
import { TremoloSpanner } from '@engine/expressions/Ornaments'

/**
 * 测试 segmentByRests 分析模块 + TremoloSpanner 类。
 * 对照 analysis/segmentByRests.py。
 */

describe('Segmenter.getSegmentsList', () => {
  it('按 Rest 分段', () => {
    // py: C4 r D E r r F → [[C], [D, E], [F]]
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Rest({ duration: 1 }))
    s.append(new Note('D4'))
    s.append(new Note('E4'))
    s.append(new Rest({ duration: 1 }))
    s.append(new Rest({ duration: 1 }))
    s.append(new Note('F4'))

    const segments = Segmenter.getSegmentsList(s)
    expect(segments).toHaveLength(3)
    expect(segments[0]).toHaveLength(1)  // [C]
    expect(segments[1]).toHaveLength(2)  // [D, E]
    expect(segments[2]).toHaveLength(1)  // [F]
  })

  it('按 Clef 分段', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new TrebleClef())
    s.append(new Note('D4'))

    const segments = Segmenter.getSegmentsList(s)
    expect(segments).toHaveLength(2)
    expect(segments[0]).toHaveLength(1)  // [C]
    expect(segments[1]).toHaveLength(1)  // [D]
  })

  it('removeEmptyLists=false 保留空段', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Rest({ duration: 1 }))
    s.append(new Note('D4'))

    const segments = Segmenter.getSegmentsList(s, false)
    // [C], [], [D]
    expect(segments.length).toBeGreaterThanOrEqual(2)
  })
})

describe('Segmenter.getIntervalList', () => {
  it('返回相邻 Note 间的音程', () => {
    // py: E4 r F G A → F→G→A = [M2, M2]（跳过 Rest）
    const s = new Stream()
    s.append(new Note('E4'))
    s.append(new Rest({ duration: 1 }))
    s.append(new Note('F4'))
    s.append(new Note('G4'))
    s.append(new Note('A4'))

    const intervals = Segmenter.getIntervalList(s)
    // E→Rest 和 Rest→F 被跳过，只剩 F→G、G→A
    expect(intervals).toHaveLength(2)
    // F4→G4 = M2
    expect(intervals[0].name).toBe('M2')
    // G4→A4 = M2
    expect(intervals[1].name).toBe('M2')
  })

  it('连续音符的音程', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('E4'))
    s.append(new Note('G4'))

    const intervals = Segmenter.getIntervalList(s)
    expect(intervals).toHaveLength(2)
    expect(intervals[0].name).toBe('M3')  // C→E
    expect(intervals[1].name).toBe('m3')  // E→G
  })
})

describe('TremoloSpanner', () => {
  it('基本属性', () => {
    const ts = new TremoloSpanner()
    expect(ts.numberOfMarks).toBe(3)  // 默认 3
    expect(ts.measured).toBe(true)
  })

  it('numberOfMarks setter 校验', () => {
    const ts = new TremoloSpanner()
    ts.numberOfMarks = 5
    expect(ts.numberOfMarks).toBe(5)
    expect(() => { ts.numberOfMarks = -1 }).toThrow()
    expect(() => { ts.numberOfMarks = 9 }).toThrow()
  })

  it('classes 包含 TremoloSpanner', () => {
    const ts = new TremoloSpanner()
    expect(ts.classes.includes('TremoloSpanner')).toBe(true)
    expect(ts.classes.includes('Spanner')).toBe(true)
  })
})
