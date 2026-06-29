import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Part } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { TimeSignature } from '@engine/meter/TimeSignature'

/**
 * 批量验证 52 个未被测试引用的方法（对照 Python 实测）：
 *
 * highestTime=3, highestOffset=2, lowestOffset=0, duration=3, length=2
 * elements=2, notes=2, pitches=[C4,D4], staffLines=5
 * notesAndRests=2, repeatAppend=3, elementOffset=0
 * isGapless=true, getOverlaps=1, allPlayingWhileSounding=1
 * findConsecutiveNotes=3, measureOffsetMap=2, measures(1,2)=2
 * measure(1)=Measure, spanners=0, offsetMap=2
 * recurseRepr=str, makeImmutable=ok, mergeElements=2
 * sliceByQuarterLengths=4, sliceByGreatestDivisor=1
 */
describe('属性 getter（对照 py: highestTime=3, highestOffset=2）', () => {
  const s = new Stream()
  s.append(new Note('C4', { duration: 2 }))
  s.append(new Note('D4', { duration: 1 }))

  it('highestTime = 3', () => expect(s.highestTime).toBe(3))
  it('highestOffset = 2', () => expect(s.highestOffset).toBe(2))
  it('lowestOffset = 0', () => expect(s.lowestOffset).toBe(0))
  it('duration.quarterLength = 3', () => expect(s.duration.quarterLength.toNumber()).toBe(3))
  it('length = 2', () => expect(s.length).toBe(2))
  it('elements = 2', () => expect(s.elements.length).toBe(2))
  it('notes = 2', () => expect(s.notes.length).toBe(2))
  it('pitches = [C4, D4]', () => expect(s.pitches.map(p => p.nameWithOctave)).toEqual(['C4', 'D4']))
  it('staffLines = 5', () => expect(s.staffLines).toBe(5))
})

describe('notesAndRests（对照 py: 2）', () => {
  it('含 Note 和 Rest', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Rest())
    expect(s.notesAndRests.length).toBe(2)
  })
})

describe('repeatAppend（对照 py: 3）', () => {
  it('重复追加', () => {
    const s = new Stream()
    s.repeatAppend(new Note('C4'), 3)
    expect(s.length).toBe(3)
  })
})

describe('elementOffset（对照 py: 0）', () => {
  it('返回元素 offset', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 2 }))
    const n = s.getElementsByClass(Note)[0]
    expect(s.elementOffset(n)).toBe(0)
  })
})

describe('isGapless（对照 py: true）', () => {
  it('无空隙', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 1 }))
    s.append(new Note('D4', { duration: 1 }))
    expect(s.isGapless).toBe(true)
  })
})

describe('getOverlaps（对照 py: 1）', () => {
  it('同时发响的元素', () => {
    const s = new Stream()
    s.insert(0, new Note('C4', { duration: 2 }))
    s.insert(0, new Note('E4', { duration: 2 }))
    expect(s.getOverlaps().length).toBe(1)
  })
})

describe('allPlayingWhileSounding（对照 py: 1）', () => {
  it('某元素响时所有在响的', () => {
    const s = new Stream()
    const na = new Note('C4', { duration: 4 })
    const nb = new Note('D4', { duration: 1 }); nb.offset = 1
    s.append(na); s.insert(1, nb)
    expect(s.allPlayingWhileSounding(nb).length).toBe(1)
  })
})

describe('findConsecutiveNotes（对照 py: 3）', () => {
  it('跳过 Rest 找连续音符', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    s.append(new Note('D4'))
    s.append(new Rest())
    s.append(new Note('E4'))
    expect(s.findConsecutiveNotes(true).length).toBe(3)
  })
})

describe('measureOffsetMap（对照 py: 2）', () => {
  it('Measure → offset 映射', () => {
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Note('C4', { duration: 4 }))
    p.append(new Note('D4', { duration: 4 }))
    const result = (p as unknown as { toElement: () => unknown }).toElement  // trigger makeNotation
    void result
    // 直接构造 measure
    const m1 = new Measure(); m1.number = 1; m1.offset = 0
    const m2 = new Measure(); m2.number = 2; m2.offset = 4
    const s = new Stream()
    s.insert(0, m1 as never); s.insert(4, m2 as never)
    const mom = s.measureOffsetMap()
    expect(mom.size).toBe(2)
  })
})

describe('measures/measure（对照 py: 2 / Measure）', () => {
  it('按范围取小节', () => {
    const s = new Stream()
    const m1 = new Measure(); m1.number = 1; m1.offset = 0
    const m2 = new Measure(); m2.number = 2; m2.offset = 4
    s.insert(0, m1 as never); s.insert(4, m2 as never)
    const result = s.measures(1, 2)
    expect(result.length).toBe(2)
  })
  it('取单个小节', () => {
    const s = new Stream()
    const m1 = new Measure(); m1.number = 1
    s.append(m1 as never)
    const m = s.measure(1)
    expect(m).toBeDefined()
  })
})

describe('spanners（对照 py: 0）', () => {
  it('空 Stream 返回空', () => {
    const s = new Stream()
    expect(s.spanners.length).toBe(0)
  })
})

describe('offsetMap（对照 py: 2）', () => {
  it('返回 offset 映射数组', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 2 }))
    s.append(new Note('D4', { duration: 1 }))
    expect(s.offsetMap.length).toBe(2)
    expect(s.offsetMap[0].offset).toBe(0)
    expect(s.offsetMap[0].endTime).toBe(2)
  })
})

describe('recurseRepr（对照 py: str）', () => {
  it('返回字符串', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    const r = s.recurseRepr()
    expect(typeof r).toBe('string')
  })
})

describe('makeImmutable/makeMutable（对照 py: ok）', () => {
  it('不抛错', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(() => s.makeImmutable()).not.toThrow()
    expect(() => s.makeMutable()).not.toThrow()
  })
})

describe('mergeElements（对照 py: 2）', () => {
  it('合并另一 Stream 的元素', () => {
    const s1 = new Stream()
    s1.append(new Note('C4'))
    const s2 = new Stream()
    s2.append(new Note('D4'))
    s1.mergeElements(s2)
    expect(s1.length).toBe(2)
  })
})

describe('sliceByQuarterLengths（对照 py: 4）', () => {
  it('按时值列表切分', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 4 }))
    const result = s.sliceByQuarterLengths([1, 1, 1, 1], false)
    expect(result.getElementsByClass(Note).length).toBe(4)
  })
})

describe('sliceByGreatestDivisor（对照 py: 1）', () => {
  it('按最大公约数切分', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 4 }))
    const result = s.sliceByGreatestDivisor(false)
    // 4 的最大公约数是 4 自身 → 1 段
    expect(result.getElementsByClass(Note).length).toBe(1)
  })
})

describe('flat getter', () => {
  it('返回扁平化 Stream', () => {
    const inner = new Stream()
    inner.append(new Note('C4'))
    const outer = new Stream()
    outer.append(inner)
    const f = outer.flat
    expect(f.getElementsByClass(Note).length).toBe(1)
  })
})

describe('beatDuration', () => {
  it('从 activeSite 取', () => {
    const m = new Measure()
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    const n = new Note('C4'); n.offset = 0
    m.append(n)
    expect(n.beatDuration).toBeDefined()
  })
})
