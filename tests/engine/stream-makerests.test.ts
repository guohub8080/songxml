import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { TimeSignature } from '@engine/meter/TimeSignature'

/**
 * makeRests 测试（对照 Python 实测）：
 *
 * py: fillGaps=True → C(0-1), Rest(1,ql=2), D(3-4)
 * py: fillGaps=False → C(0-1), D(3-4)（不填中间）
 */
describe('makeRests fillGaps=True（对照 py: 插入 Rest@1 ql=2）', () => {
  it('C(0-1) 和 D(3-4) 之间插入 Rest', () => {
    const s = new Stream()
    s.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const c = new Note('C4', { duration: 1 })
    const d = new Note('D4', { duration: 1 })
    d.offset = 3
    s.append(c)
    s.insert(3, d)

    const result = s.makeRests({ fillGaps: true, inPlace: false })
    const rests = result.getElementsByClass(Rest)
    expect(rests.length).toBeGreaterThanOrEqual(1)
    // 中间休止在 offset=1, ql=2
    const midRest = rests.find(r => r.offset === 1)
    expect(midRest).toBeDefined()
    expect(midRest!.quarterLength).toBe(2)
  })
})

describe('makeRests fillGaps=False（对照 py: 不插入中间休止）', () => {
  it('C(0-1) 和 D(3-4) 之间不插入 Rest', () => {
    const s = new Stream()
    s.append(new TimeSignature({ beats: 4, beatType: 4 }))
    const c = new Note('C4', { duration: 1 })
    const d = new Note('D4', { duration: 1 })
    d.offset = 3
    s.append(c)
    s.insert(3, d)

    const result = s.makeRests({ fillGaps: false, inPlace: false })
    const rests = result.getElementsByClass(Rest)
    // fillGaps=False 不在中间插入
    const midRest = rests.find(r => r.offset === 1)
    expect(midRest).toBeUndefined()
  })
})

describe('makeRests 尾部填充', () => {
  it('小节末尾不足时补 Rest', () => {
    const s = new Stream()
    s.append(new TimeSignature({ beats: 4, beatType: 4 }))
    s.append(new Note('C4', { duration: 2 }))  // 只用了 2/4 拍
    const result = s.makeRests({ fillGaps: false, inPlace: false })
    const rests = result.getElementsByClass(Rest)
    // 尾部应该有 2 拍休止
    expect(rests.length).toBeGreaterThanOrEqual(1)
    expect(rests[0].quarterLength).toBe(2)
  })
})
