import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Measure } from '@engine/stream/measure'

/**
 * 批量验证方法（对照 Python 实测）：
 *
 * getElementAtOrBefore（py: offset 2 → D4@1）
 * transpose（py: C4 + 2 → D4）
 * invertDiatonic（py: E4 around C4 → A3）
 * chordify（py: C4@0 + E4@0 → Chord）
 * template（py: 清空内容保留属性）
 * first/last（py: C/D）
 * offsetMap（py: offset=0, endTime=1）
 * pitches（py: C4, D4）
 */
describe('getElementAtOrBefore（对照 py: offset 2 → D4@1）', () => {
  it('取小于等于 offset 的最后一个', () => {
    const s = new Stream()
    s.insert(0, new Note('C4'))
    s.insert(1, new Note('D4'))
    s.insert(3, new Note('E4'))
    const el = s.getElementAtOrBefore(2)
    expect(el).toBeDefined()
    expect(el!.offset).toBe(1)
  })
})

describe('transpose（对照 py: C4 + 2 → D4）', () => {
  it('半音移调', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.transpose(2, true)
    const notes = s.getElementsByClass(Note)
    expect(notes[0].pitch.midi).toBe(62) // D4
  })
})

describe('chordify（对照 py: C4@0 + E4@0 → Chord）', () => {
  it('同时发音聚合', () => {
    const s = new Stream()
    s.insert(0, new Note('C4', { duration: 4 }))
    s.insert(0, new Note('E4', { duration: 4 }))
    const c = s.chordify(false)
    expect(c.getElementsByClassName('Chord').length).toBe(1)
  })
})

describe('template（对照 py: 保留属性，清空内容）', () => {
  it('清空内容', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    const t = s.template()
    expect(t.getElementsByClass(Note).length).toBe(0)
  })
})

describe('first/last（对照 py: C/D）', () => {
  it('取首尾', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    expect((s.first() as Note).pitch.step).toBe('C')
    expect((s.last() as Note).pitch.step).toBe('D')
  })
})

describe('offsetMap（对照 py: offset=0, endTime=1）', () => {
  it('返回 offset 映射', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    const om = s.offsetMap
    expect(om.length).toBe(2)
    expect(om[0].offset).toBe(0)
    expect(om[0].endTime).toBe(1)
  })
})

describe('pitches（对照 py: C4, D4）', () => {
  it('提取所有 pitch', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    expect(s.pitches.map(p => p.nameWithOctave)).toEqual(['C4', 'D4'])
  })
})

describe('notesAndRests（对照 py: 2 个）', () => {
  it('含 Note 和 Rest', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Rest())
    expect(s.notesAndRests.length).toBe(2)
  })
})

describe('extendDuration（对照 py: 不改变无间隔流）', () => {
  it('连续音符不延伸', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Note('D4', { duration: 1 }))
    s.extendDuration('Note')
    const notes = s.getElementsByClass(Note)
    expect(notes[0].quarterLength).toBe(1) // 不延伸
  })
})

describe('storeAtEnd + endElements', () => {
  it('存储末尾元素', () => {
    const s = new Stream()
    const barline = new Note('C4') // 占位
    s.storeAtEnd(barline)
    expect(s.endElements.length).toBe(1)
  })
})
