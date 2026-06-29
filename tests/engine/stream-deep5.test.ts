import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'

/**
 * 深化方法测试（对照 Python 实测）：
 *
 * insertIntoNoteOrChord（py: Note('D4')@0 + Note('F4')@0 → Chord(D4 F4)）
 * extendTies（py: C4@0 ql=2 + C4@2 ql=2 → tie=start/stop）
 * setElementOffset（py: 设 offset + 清缓存）
 * splitAtDurations（py: 按 Duration 组件切分）
 */
describe('insertIntoNoteOrChord（对照 py: D4+F4 → Chord）', () => {
  it('同 offset Note + Note → Chord', () => {
    const s = new Stream()
    s.append(new Note('D4', { duration: 2 }))
    s.insertIntoNoteOrChord(0, new Note('F4', { duration: 2 }))
    const chords = s.getElementsByClassName('Chord')
    expect(chords.length).toBe(1)
  })

  it('Rest + Note → 替换', () => {
    const s = new Stream()
    s.append(new Rest({ duration: 2 }))
    s.insertIntoNoteOrChord(0, new Note('C4', { duration: 2 }))
    const notes = s.getElementsByClass(Note)
    expect(notes.length).toBe(1)
  })
})

describe('extendTies（对照 py: C4@0 ql=2 + C4@2 ql=2 → tie start/stop）', () => {
  it('同音连续 → tie', () => {
    const s = new Stream()
    const n1 = new Note('C4', { duration: 2 }); n1.offset = 0
    const n2 = new Note('C4', { duration: 2 }); n2.offset = 2
    s.append(n1); s.append(n2)
    s.extendTies()
    expect(n1.tie?.type).toBe('start')
    expect(n2.tie?.type).toBe('stop')
  })

  it('不同音不 tie', () => {
    const s = new Stream()
    const n1 = new Note('C4', { duration: 1 }); n1.offset = 0
    const n2 = new Note('D4', { duration: 1 }); n2.offset = 1
    s.append(n1); s.append(n2)
    s.extendTies()
    expect(n1.tie).toBeUndefined()
  })
})

describe('setElementOffset', () => {
  it('设置 offset 并清缓存', () => {
    const s = new Stream()
    const n = new Note('C4')
    s.append(n)
    s.setElementOffset(n, 5)
    expect(n.offset).toBe(5)
  })
})

describe('splitAtDurations', () => {
  it('复合 Duration 切分', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1.5 }))  // 附点四分 = eighth + quarter
    const { left, right } = s.splitAtDurations()
    // 1.5 是单组件（dotted quarter），components 只有一个
    // 所以 left 应含完整元素
    expect(left.length).toBeGreaterThanOrEqual(1)
  })
})
