import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Chord } from '@engine/chord/Chord'
import { Measure } from '@engine/stream/measure'

/**
 * Stream 迭代器系统接入测试（任务1）。
 *
 * 验证 getElementsByClass/recurse 返回 array-like 迭代器，
 * 支持 `notes[0]`/`length`/`for...of`/`.map` 的同时支持链式 `.stream()`/`.getElementsByClass()`。
 */
describe('Stream 迭代器: getElementsByClass 返回 array-like 迭代器', () => {
  it('支持下标访问 notes[0]', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    const notes = s.getElementsByClass(Note)
    expect(notes[0].pitch.step).toBe('C')
    expect(notes[1].pitch.step).toBe('D')
  })

  it('支持 length', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    s.append(new Rest())
    expect(s.getElementsByClass(Note).length).toBe(2)
    expect(s.getElementsByClass(Rest).length).toBe(1)
  })

  it('支持 for...of 遍历', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    const steps: string[] = []
    for (const n of s.getElementsByClass(Note)) {
      steps.push(n.pitch.step)
    }
    expect(steps).toEqual(['C', 'D'])
  })

  it('支持 spread 和 Array.from', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    const arr1 = [...s.getElementsByClass(Note)]
    const arr2 = Array.from(s.getElementsByClass(Note))
    expect(arr1.length).toBe(2)
    expect(arr2.length).toBe(2)
  })

  it('支持数组方法 map/filter', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    s.append(new Note('E4'))
    const notes = s.getElementsByClass(Note)
    const steps = notes.map(n => n.pitch.step)
    expect(steps).toEqual(['C', 'D', 'E'])
    const high = notes.filter(n => n.pitch.midi > 60)
    expect(high.length).toBe(2)
  })

  it('支持链式 .stream() 返回新 Stream', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Rest())
    s.append(new Note('D4'))
    const notesStream = s.getElementsByClass(Note).stream()
    expect(notesStream.length).toBe(2)
    expect(notesStream instanceof Stream).toBe(true)
  })
})

describe('Stream 迭代器: recurse 返回 RecursiveIterator', () => {
  it('递归遍历嵌套 Stream 的元素', () => {
    const outer = new Stream()
    const inner = new Stream()
    inner.append(new Note('E4'))
    outer.append(new Note('C4'))
    outer.append(inner)
    outer.append(new Note('D4'))
    // recurse 应该包含内层 Stream 的 Note E4
    const all = outer.recurse()
    expect(all.length).toBe(4) // C4, inner(Stream), E4, D4
  })

  it('recurse 支持 array-like 访问 + for...of', () => {
    const outer = new Stream()
    const inner = new Stream()
    inner.append(new Note('E4'))
    outer.append(new Note('C4'))
    outer.append(inner)
    const rec = outer.recurse()
    // 可迭代
    const arr = [...rec]
    expect(arr.length).toBeGreaterThan(0)
  })

  it('recurse 后链式 getElementsByClass', () => {
    const outer = new Stream()
    const inner = new Stream()
    inner.append(new Note('E4'))
    inner.append(new Rest())
    outer.append(new Note('C4'))
    outer.append(inner)
    // 递归找所有 Note（含内层）
    const allNotes = outer.recurse().getElementsByClass(Note).stream()
    expect(allNotes.length).toBe(2) // C4 + E4
  })

  it('嵌套 Measure 的 recurse', () => {
    const score = new Stream()
    const m = new Measure()
    m.number = 1
    m.append(new Note('C4'))
    m.append(new Note('D4'))
    score.append(m)
    const notes = score.recurse().getElementsByClass(Note).stream()
    expect(notes.length).toBe(2)
  })
})
