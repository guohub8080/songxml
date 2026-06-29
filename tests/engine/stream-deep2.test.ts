import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'

/**
 * 深化方法测试（对照 Python 实测）：
 *
 * splitAtQuarterLength（py: ql=4 Note split@1.5 → left ql=1.5 tie=start, right ql=2.5 tie=stop）
 * getElementsByOffset（py: (1,3)→3, mustBeginInSpan=True→3）
 * sorted（py: 返回新对象，不修改原）
 */
describe('Stream.splitAtQuarterLength（对照 py: split@1.5 → left ql=1.5 tie=start, right ql=2.5 tie=stop）', () => {
  it('切分单个长音符', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 4 }))
    const { left, right } = s.splitAtQuarterLength(1.5)
    const leftNotes = left.getElementsByClass(Note)
    const rightNotes = right.getElementsByClass(Note)
    expect(leftNotes.length).toBe(1)
    expect(leftNotes[0].quarterLength).toBe(1.5)
    expect(leftNotes[0].tie?.type).toBe('start')
    expect(rightNotes.length).toBe(1)
    expect(rightNotes[0].quarterLength).toBe(2.5)
    expect(rightNotes[0].tie?.type).toBe('stop')
  })

  it('完全在左半的元素不切分', () => {
    const s = new Stream()
    s.insert(0, new Note('C4', { duration: 1 }))
    s.insert(1, new Note('D4', { duration: 4 }))  // 跨切分点
    const { left, right } = s.splitAtQuarterLength(3)
    const leftNotes = left.getElementsByClass(Note)
    expect(leftNotes.length).toBe(2)  // C4 完整 + D4 切分左半
  })
})

describe('Stream.getElementsByOffset（对照 py: (1,3)→3, mustBeginInSpan→3）', () => {
  it('区间搜索返回所有部分重叠的元素', () => {
    const s = new Stream()
    s.insert(0, new Note('C4'))
    s.insert(1, new Note('D4'))
    s.insert(2, new Note('E4'))
    s.insert(3, new Note('F4'))
    const result = s.getElementsByOffset(1, 3)
    expect(result.length).toBe(3)  // D4, E4, F4（F4 offset=3 在 [1,3] 右边界）
  })

  it('mustBeginInSpan=true', () => {
    const s = new Stream()
    s.insert(0, new Note('C4'))
    s.insert(1, new Note('D4'))
    s.insert(2, new Note('E4'))
    s.insert(3, new Note('F4'))
    const result = s.getElementsByOffset(1, 3, true)
    expect(result.length).toBe(3)  // D4, E4, F4 起始在 [1,3]
  })

  it('兼容旧签名（单参数）', () => {
    const s = new Stream()
    s.insert(0, new Note('C4', { duration: 2 }))
    const result = s.getElementsByOffset(1)  // offset 1 在 C4 的 [0,2) 内
    expect(result.length).toBe(1)
  })
})

describe('Stream.sorted（对照 py: 返回新对象）', () => {
  it('返回排序后的新 Stream', () => {
    const s = new Stream()
    s.insert(2, new Note('E4'))
    s.insert(0, new Note('C4'))
    s.insert(1, new Note('D4'))
    const sorted = s.sorted()
    expect(sorted).not.toBe(s)  // 不是同一对象
    const notes = sorted.getElementsByClass(Note)
    expect(notes[0].offset).toBe(0)
    expect(notes[1].offset).toBe(1)
    expect(notes[2].offset).toBe(2)
  })
})
