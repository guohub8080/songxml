import { describe, it, expect } from 'vitest'
import { removeDuplicates } from '@engine/stream/tools'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { TrebleClef, BassClef, Clef } from '@engine/clef/Clef'
import { KeySignature } from '@engine/key/KeySignature'
import { TimeSignature } from '@engine/meter/TimeSignature'

/**
 * tools.py 翻译测试（对照 stream/tools.py removeDuplicates）。
 */
describe('removeDuplicates', () => {
  it('移除重复的谱号', () => {
    const s = new Stream()
    s.append(new TrebleClef())
    s.append(new Note('C4'))
    s.append(new TrebleClef())  // 重复
    s.append(new Note('D4'))
    removeDuplicates(s)
    // 重复的 TrebleClef 应被移除
    const clefs = s.recurse().getElementsByClass(Clef).stream()
    expect(clefs.length).toBe(1)
  })

  it('保留不同的谱号', () => {
    const s = new Stream()
    s.append(new TrebleClef())
    s.append(new Note('C4'))
    s.append(new BassClef())  // 不同，保留
    s.append(new Note('D4'))
    removeDuplicates(s)
    const clefs = s.recurse().getElementsByClass(Clef).stream()
    expect(clefs.length).toBe(2)  // 两个不同的都保留
  })

  it('移除重复的调号', () => {
    const s = new Stream()
    s.append(new KeySignature({ fifths: 2 }))
    s.append(new Note('C4'))
    s.append(new KeySignature({ fifths: 2 }))  // 重复
    removeDuplicates(s)
    const keys = s.recurse().getElementsByClass(KeySignature).stream()
    expect(keys.length).toBe(1)
  })

  it('移除重复的拍号', () => {
    const s = new Stream()
    s.append(new TimeSignature({ beats: 3, beatType: 4 }))
    s.append(new Note('C4'))
    s.append(new TimeSignature({ beats: 3, beatType: 4 }))  // 重复
    removeDuplicates(s)
    const ts = s.recurse().getElementsByClass(TimeSignature).stream()
    expect(ts.length).toBe(1)
  })

  it('不移除 Note 重复（默认只查 clef/key/time）', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('C4'))  // 重复但 Note 不在默认范围
    s.append(new Note('C4'))
    removeDuplicates(s)
    const notes = s.recurse().getElementsByClass(Note).stream()
    expect(notes.length).toBe(3)  // Note 重复不处理
  })

  it('inPlace=false 返回新 Stream，不修改原', () => {
    const s = new Stream()
    s.append(new TrebleClef())
    s.append(new TrebleClef())
    const s2 = removeDuplicates(s, undefined, false)
    // 原始未变（仍有 2 个）
    expect(s.recurse().getElementsByClass(Clef).stream().length).toBe(2)
    // 新的已去重
    expect(s2.recurse().getElementsByClass(Clef).stream().length).toBe(1)
    expect(s2).not.toBe(s)
  })

  it('单个元素时不处理', () => {
    const s = new Stream()
    s.append(new TrebleClef())
    removeDuplicates(s)
    expect(s.recurse().getElementsByClass(Clef).stream().length).toBe(1)
  })

  it('不受支持的类抛错', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(() => removeDuplicates(s, [Note])).toThrow()
  })
})
