import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { TimeSignature } from '@engine/meter/TimeSignature'

/**
 * 15 个补全方法测试。
 */
describe('cloneEmpty', () => {
  it('返回空 Stream', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    const empty = s.cloneEmpty()
    expect(empty.length).toBe(0)
    expect(empty.derivation.origin).toBe(s)
  })
})

describe('getElementAfterElement', () => {
  it('取后续元素', () => {
    const s = new Stream()
    const a = new Note('C4'); const b = new Note('D4')
    s.append(a); s.append(b)
    expect(s.getElementAfterElement(a)).toBe(b)
  })
  it('带类过滤', () => {
    const s = new Stream()
    const a = new Note('C4')
    s.append(a); s.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const b2 = new Note('D4')
    s.append(b2)
    expect(s.getElementAfterElement(a, ['Note'])).toBe(b2)
  })
})

describe('getElementById', () => {
  it('按 id 查找', () => {
    const s = new Stream()
    const n = new Note('C4'); n.id = 'note1'
    s.append(n)
    expect(s.getElementById('note1')).toBe(n)
  })
})

describe('getElementsNotOfClass', () => {
  it('排除指定类', () => {
    const s = new Stream()
    s.append(new TimeSignature({ beats: 4, beatType: 4 }))
    s.append(new Note('C4'))
    const result = s.getElementsNotOfClass('Note')
    expect(result.length).toBe(1)  // 只有 TimeSignature
  })
})

describe('hasMeasures / hasVoices', () => {
  it('hasMeasures', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(s.hasMeasures()).toBe(false)
    const s2 = new Stream()
    const m = new Measure(); m.number = 1
    s2.append(m)
    expect(s2.hasMeasures()).toBe(true)
  })
  it('hasVoices', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(s.hasVoices()).toBe(false)
  })
})

describe('highestOffset', () => {
  it('最大 offset', () => {
    const s = new Stream()
    s.insert(0, new Note('C4'))
    s.insert(5, new Note('D4'))
    expect(s.highestOffset).toBe(5)
  })
})

describe('pop', () => {
  it('弹出最后一个', () => {
    const s = new Stream()
    const a = new Note('C4'); const b = new Note('D4')
    s.append(a); s.append(b)
    const popped = s.pop()
    expect(popped).toBe(b)
    expect(s.length).toBe(1)
  })
})

describe('setElementOffset', () => {
  it('设置 offset', () => {
    const s = new Stream()
    const n = new Note('C4')
    s.append(n)
    s.setElementOffset(n, 5)
    expect(n.offset).toBe(5)
  })
})

describe('staffLines', () => {
  it('默认 5', () => {
    const s = new Stream()
    expect(s.staffLines).toBe(5)
  })
})

describe('mergeAttributes', () => {
  it('合并 id/groups', () => {
    const s1 = new Stream()
    const s2 = new Stream()
    s2.id = 'test-id'
    s2.groups = ['group1']
    s1.mergeAttributes(s2)
    expect(s1.id).toBe('test-id')
    expect(s1.groups).toContain('group1')
  })
})
