import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { TrebleClef } from '@engine/clef/Clef'

describe('Stream 基本操作', () => {
  it('append + length', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    expect(s.length).toBe(2)
  })

  it('append array', () => {
    const s = new Stream()
    s.append([new Note('C4'), new Note('D4'), new Note('E4')])
    expect(s.length).toBe(3)
  })

  it('insert at offset', () => {
    const s = new Stream()
    s.insert(5, new Note('C4'))
    expect(s.first()?.offset).toBe(5)
  })

  it('remove', () => {
    const s = new Stream()
    const n = new Note('C4')
    s.append(n)
    s.append(new Note('D4'))
    s.remove(n)
    expect(s.length).toBe(1)
  })

  it('storeAtEnd', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.storeAtEnd(new Note('G4'))
    expect(s.coreLength).toBe(1)
    expect(s.endElements.length).toBe(1)
    expect(s.length).toBe(2)
  })

  it('clear', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.clear()
    expect(s.length).toBe(0)
  })
})

describe('Stream 时间属性', () => {
  it('highestTime', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Note('D4', { duration: 2 }))
    expect(s.highestTime).toBe(3)
  })

  it('highestTime 空 Stream', () => {
    const s = new Stream()
    expect(s.highestTime).toBe(0)
  })

  it('lowestOffset', () => {
    const s = new Stream()
    s.insert(5, new Note('C4'))
    s.insert(2, new Note('D4'))
    expect(s.lowestOffset).toBe(2)
  })
})

describe('Stream 查询', () => {
  it('getElementsByClass', () => {
    const s = new Stream()
    s.append(new TrebleClef())
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    const notes = s.getElementsByClass(Note)
    expect(notes.length).toBe(2)
  })

  it('first / last', () => {
    const s = new Stream()
    s.insert(0, new Note('C4'))
    s.insert(5, new Note('D4'))
    expect(s.first()?.pitch.step).toBe('C')
    expect(s.last()?.pitch.step).toBe('D')
  })

  it('get by index', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    expect(s.get(1)?.pitch.step).toBe('D')
  })

  it('迭代', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('E4'))
    s.append(new Note('G4'))
    const steps: string[] = []
    for (const n of s) {
      steps.push((n as Note).pitch.step)
    }
    expect(steps).toEqual(['C', 'E', 'G'])
  })
})

describe('Stream notes/notesAndRests', () => {
  it('notes 过滤', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Rest({ duration: 1 }))
    s.append(new Note('D4'))
    expect(s.notes.length).toBe(2)
  })

  it('notesAndRests', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Rest({ duration: 1 }))
    expect(s.notesAndRests.length).toBe(2)
  })
})

describe('Stream recurse/flatten', () => {
  it('recurse 嵌套', () => {
    const outer = new Stream()
    const inner = new Stream()
    inner.append(new Note('C4'))
    outer.append(inner)
    outer.append(new Note('D4'))
    const all = Array.from(outer.recurse())
    expect(all.length).toBe(3) // inner + C4 + D4
  })

  it('flatten', () => {
    const outer = new Stream()
    const inner = new Stream()
    inner.append(new Note('C4'))
    outer.append(inner)
    outer.append(new Note('D4'))
    const flat = outer.flatten()
    expect(flat.length).toBe(2) // C4 + D4 (不含 Stream)
  })
})

describe('Stream sort', () => {
  it('sort 按 offset', () => {
    const s = new Stream()
    s.insert(3, new Note('C4'))
    s.insert(1, new Note('D4'))
    s.sort()
    expect(s.get(0)?.offset).toBe(1)
    expect(s.get(1)?.offset).toBe(3)
  })

  it('sortedFits', () => {
    const s = new Stream()
    s.insert(0, new Note('C4'))
    s.insert(1, new Note('D4'))
    expect(s.sortedFits).toBe(true)
  })
})
