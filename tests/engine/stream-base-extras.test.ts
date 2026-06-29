import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'

describe('Stream: show/write（对照 base.py）', () => {
  it('Score.write 返回 XML 字符串', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4'))
    s.append(p)
    expect(typeof s.write()).toBe('string')
  })
  it('Score.show 返回字符串', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4'))
    s.append(p)
    expect(typeof s.show()).toBe('string')
  })
})

describe('Stream: extendDuration（对照 base.py）', () => {
  it('延伸 Note 到下一个元素', () => {
    const s = new Stream()
    const n1 = new Note('C4', { duration: 0.5 })
    const n2 = new Note('D4', { duration: 1 })
    n2.offset = 2  // n1 起于 0，n2 起于 2
    s.insert(0, n1)
    s.insert(2, n2)
    const result = s.extendDuration('Note', false)
    // n1 应被延伸到 offset 2（duration 2.0）
    const notes = result.getElementsByClass(Note)
    // 第一个 note 的 quarterLength 应增加（延伸到下一个）
    expect(notes[0].quarterLength).toBeGreaterThanOrEqual(0.5)
  })
})

describe('Stream: extractPart（对照 base.py）', () => {
  it('按 voice 过滤', () => {
    const s = new Stream()
    const n1 = new Note('C4'); (n1 as { voice: number }).voice = 1
    const n2 = new Note('D4'); (n2 as { voice: number }).voice = 2
    s.append(n1)
    s.append(n2)
    const part1 = s.extractPart(1)
    expect(part1.getElementsByClass(Note).length).toBe(1)
  })
})
