import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { StreamException } from '@engine/exceptions21'

/**
 * plot/isSequence/insert/remove 深化测试。
 */
describe('plot（对照 py: 不抛错，可视化空操作）', () => {
  it('不抛错', () => {
    const s = new Stream()
    expect(() => s.plot()).not.toThrow()
  })
})

describe('isSequence（简化实现：≥12 pitchClass）', () => {
  it('12 音不同 → true', () => {
    const s = new Stream()
    for (const n of ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']) {
      s.append(new Note(n + '4'))
    }
    expect(s.isSequence()).toBe(true)
  })
  it('3 音 → false', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    s.append(new Note('E4'))
    expect(s.isSequence()).toBe(false)
  })
})

describe('remove 完整参数（对照 py: recurse/errorIfMissing）', () => {
  it('errorIfMissing 找不到抛错', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(() => s.remove(new Note('D4'), false, true)).toThrow(StreamException)
  })
  it('不抛错时静默返回', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(() => s.remove(new Note('D4'), false, false)).not.toThrow()
  })
})

describe('insert 数组形式', () => {
  it('insert([offset, element])', () => {
    const s = new Stream()
    const n = new Note('C4')
    s.insert([2, n])
    expect(n.offset).toBe(2)
  })
})
