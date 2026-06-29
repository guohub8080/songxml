import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { TimeSignature } from '@engine/meter/TimeSignature'

/**
 * P2 参数补全测试：template / padAsAnacrusis / lyrics / removeConsecutiveRests / sliceAtOffsets。
 * 期望值对照 Python 实测（/ref_p2*.py）。
 */

describe('Stream.template（fillWithRests / classFilterList / retainVoices）', () => {
  it('fillWithRests=true 用 Rest 填满', () => {
    const m = new Measure()
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    const t = m.template({ fillWithRests: true })
    expect(t.elements.length).toBe(1)
    expect(t.elements[0].classes.includes('Rest')).toBe(true)
  })

  it('fillWithRests=false 不填 Rest', () => {
    const m = new Measure()
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    const t = m.template({ fillWithRests: false })
    expect(t.elements.some(e => e.classes.includes('Rest'))).toBe(false)
  })

  it('保留 clef/key/time', () => {
    const m = new Measure()
    m.timeSignature = new TimeSignature({ beats: 3, beatType: 4 })
    const t = m.template()
    expect((t as unknown as { timeSignature: TimeSignature }).timeSignature).toBe(m.timeSignature)
  })
})

describe('Measure.padAsAnacrusis（useInitialRests）', () => {
  it('基础：未填满时设 paddingLeft 使内容右对齐（1q in 3/4 → paddingLeft=2）', () => {
    const m = new Measure()
    m.timeSignature = new TimeSignature({ beats: 3, beatType: 4 })
    m.append(new Note('C4', { duration: 1 }))
    m.padAsAnacrusis()
    expect(m.paddingLeft).toBe(2)
  })

  it('useInitialRests=true 移除开头 Rest 并重新计算', () => {
    // 3/4：开头 half rest(2) + quarter note(1) → 移除 rest 后剩 1q，paddingLeft=2
    const m = new Measure()
    m.timeSignature = new TimeSignature({ beats: 3, beatType: 4 })
    m.append(new Rest({ duration: 2 }))
    m.append(new Note('C4', { duration: 1 }))
    m.padAsAnacrusis(true, true)
    expect(m.paddingLeft).toBe(2)
    // rest 被移除
    expect(m.elements.some(e => e.classes.includes('Rest'))).toBe(false)
  })

  it('已填满（proportion>=1）不改 paddingLeft', () => {
    const m = new Measure()
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    m.paddingLeft = 0
    for (let i = 0; i < 4; i++) m.append(new Note('C4', { duration: 1 }))
    m.padAsAnacrusis()
    expect(m.paddingLeft).toBe(0)
  })
})

describe('Stream.lyrics（ignoreBarlines）', () => {
  it('ignoreBarlines=true（默认）递归收集', () => {
    const s = new Stream()
    const n1 = new Note('C4', { duration: 1 })
    n1.addLyric('hello', 1)
    const n2 = new Note('D4', { duration: 1 })
    n2.addLyric('world', 1)
    s.append(n1); s.append(n2)
    expect(s.lyrics()).toEqual({ 1: ['hello', 'world'] })
  })

  it('ignoreBarlines=false 不递归进嵌套容器', () => {
    const outer = new Stream()
    const inner = new Stream()
    const n = new Note('C4', { duration: 1 })
    n.addLyric('deep', 1)
    inner.append(n)
    outer.append(inner as never)
    // ignoreBarlines=false → 仅 outer 层，不进入 inner
    expect(outer.lyrics(false, true)).toEqual({})
    // ignoreBarlines=true → 递归进入
    expect(outer.lyrics(true, true)).toEqual({ 1: ['deep'] })
  })
})

describe('Stream.removeConsecutiveRests（阈值）', () => {
  it('连续 Rest >= 阈值（默认2）→ 合并为单个', () => {
    const s = new Stream()
    for (let i = 0; i < 3; i++) s.append(new Rest({ duration: 1 }))
    s.removeConsecutiveRests()
    const rests = s.elements.filter(e => e.classes.includes('Rest'))
    expect(rests.length).toBe(1)
    expect((rests[0] as unknown as { quarterLength: number }).quarterLength).toBe(3)
  })

  it('连续 Rest < 阈值 → 保持原样', () => {
    const s = new Stream()
    for (let i = 0; i < 2; i++) s.append(new Rest({ duration: 1 }))
    s.removeConsecutiveRests(5) // 阈值 5 > 数量 2
    const rests = s.elements.filter(e => e.classes.includes('Rest'))
    expect(rests.length).toBe(2) // 不合并
  })

  it('中间夹音符 → 各段独立判断', () => {
    const s = new Stream()
    s.append(new Rest({ duration: 1 }))
    s.append(new Rest({ duration: 1 }))
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Rest({ duration: 1 })) // 这段只有 1 个，<2 不合并
    s.removeConsecutiveRests(2)
    const rests = s.elements.filter(e => e.classes.includes('Rest'))
    expect(rests.length).toBe(2) // 第一段合并为1 + 第三段1个 = 2
  })
})

describe('Stream.sliceAtOffsets（addTies 收尾）', () => {
  it('切分带 tie 的音符：最后一段 tie 应为 stop', () => {
    const s = new Stream()
    const n = new Note('C4', { duration: 4 })
    ;(n as unknown as { tie: { type: string } }).tie = { type: 'start' }
    s.append(n)
    const result = s.sliceAtOffsets([1, 2, 3], false, true)
    // 4 段：start, continue, continue, 最后应 stop
    const cNotes = result.elements.filter(e => e.classes.includes('Note'))
    expect(cNotes.length).toBe(4)
    const lastTie = (cNotes[3] as unknown as { tie?: { type: string } }).tie
    expect(lastTie?.type).toBe('stop')
  })
})
