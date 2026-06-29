import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Measure } from '@engine/stream/measure'
import { Lyric } from '@engine/note/Lyric'
import { TimeSignature } from '@engine/meter/TimeSignature'

/**
 * 最终验证：剩余43个未被直接测试引用的方法。
 * 对照 Python 参考实现的行为。
 */
describe('clear', () => {
  it('清空', () => {
    const s = new Stream(); s.append(new Note('C4'))
    s.clear(); expect(s.length).toBe(0)
  })
})
describe('clone', () => {
  it('深拷贝', () => {
    const s = new Stream(); s.append(new Note('C4'))
    const s2 = s.clone(); expect(s2.length).toBe(1)
    expect(s2).not.toBe(s)
  })
})
describe('sort/sorted', () => {
  it('排序', () => {
    const s = new Stream(); s.insert(2, new Note('E4')); s.insert(0, new Note('C4'))
    s.sort()
    expect(s.getElementsByClass(Note)[0].offset).toBe(0)
  })
  it('sorted 返回新', () => {
    const s = new Stream(); s.insert(2, new Note('E4')); s.insert(0, new Note('C4'))
    const s2 = s.sorted()
    expect(s2).not.toBe(s)
  })
})
describe('removeByClass/removeByNotOfClass', () => {
  it('removeByClass', () => {
    const s = new Stream(); s.append(new Note('C4')); s.append(new Rest())
    s.removeByClass(['Rest']); expect(s.length).toBe(1)
  })
  it('removeByNotOfClass', () => {
    const s = new Stream(); s.append(new Note('C4')); s.append(new Rest())
    s.removeByNotOfClass(['Note']); expect(s.length).toBe(1)
  })
})
describe('insertAndShift', () => {
  it('插入并平移', () => {
    const s = new Stream(); s.insert(0, new Note('C4', { duration: 1 }))
    s.insertAndShift(0, new Note('B4', { duration: 1 }))
    expect(s.length).toBe(2)
  })
})
describe('repeatInsert/transferOffsetToElements', () => {
  it('repeatInsert', () => {
    const s = new Stream(); s.repeatInsert(new Note('C4'), [0, 1, 2])
    expect(s.length).toBe(3)
  })
  it('transferOffsetToElements', () => {
    const s = new Stream(); s.repeatInsert(new Note('C4'), [0, 1, 2])
    s.offset = 10; s.transferOffsetToElements()
    expect(s.offset).toBe(0)
    expect(s.lowestOffset).toBe(10)
  })
})
describe('shiftElements', () => {
  it('平移 offset', () => {
    const s = new Stream(); s.insert(0, new Note('C4'))
    s.shiftElements(5); expect(s.first()!.offset).toBe(5)
  })
})
describe('simultaneousAttacks/playingWhenAttacked', () => {
  it('simultaneousAttacks', () => {
    const s1 = new Stream(); s1.repeatInsert(new Note('C4'), [0, 1, 2])
    const s2 = new Stream(); s2.repeatInsert(new Note('D4'), [0, 2])
    expect(s1.simultaneousAttacks(s2)).toEqual([0, 2])
  })
  it('playingWhenAttacked', () => {
    const s = new Stream()
    s.insert(0, new Note('C4', { duration: 4 }))
    const n2 = new Note('D4', { duration: 1 }); n2.offset = 2
    s.insert(2, n2)
    expect(s.playingWhenAttacked(n2).length).toBe(1)
  })
})
describe('splitAtQuarterLength', () => {
  it('切分 Stream', () => {
    const s = new Stream(); s.append(new Note('C4', { duration: 4 }))
    const { left, right } = s.splitAtQuarterLength(1.5)
    expect(left.getElementsByClass(Note).length).toBe(1)
    expect(right.getElementsByClass(Note).length).toBe(1)
  })
})
describe('getElementsByOffset', () => {
  it('单参数', () => {
    const s = new Stream(); s.insert(0, new Note('C4', { duration: 2 }))
    expect(s.getElementsByOffset(1).length).toBe(1)
  })
})
describe('extractContext/extractPart', () => {
  it('extractContext', () => {
    const s = new Stream(); s.repeatInsert(new Note('C4'), [0, 1, 2, 3, 4])
    const target = s.getElementsByClass(Note)[2]
    const ctx = s.extractContext(target, 1, 1)
    expect(ctx.length).toBeGreaterThan(0)
  })
  it('extractPart', () => {
    const s = new Stream()
    const n1 = new Note('C4'); (n1 as { voice: number }).voice = 1
    const n2 = new Note('D4'); (n2 as { voice: number }).voice = 2
    s.append(n1); s.append(n2)
    expect(s.extractPart(1).length).toBe(1)
  })
})
describe('addGroupForElements', () => {
  it('添加组标签', () => {
    const s = new Stream(); s.append(new Note('C4'))
    s.addGroupForElements('g1', 'Note')
    expect(s.getElementsByGroup('g1').length).toBe(1)
  })
})
describe('isWellFormedNotation', () => {
  it('排序的 Stream 是 well-formed', () => {
    const s = new Stream(); s.insert(0, new Note('C4')); s.insert(1, new Note('D4'))
    expect(s.isWellFormedNotation()).toBe(true)
  })
})
describe('makeVoices/voicesToParts/explode/flattenUnnecessaryVoices/expandRepeats', () => {
  it('makeVoices 不抛错', () => {
    const s = new Stream(); s.append(new Note('C4'))
    expect(() => s.makeVoices(false)).not.toThrow()
  })
  it('voicesToParts 不抛错', () => {
    const s = new Stream(); s.append(new Note('C4'))
    expect(() => s.voicesToParts()).not.toThrow()
  })
  it('explode 不抛错', () => {
    const s = new Stream(); s.append(new Note('C4'))
    expect(() => s.explode()).not.toThrow()
  })
  it('flattenUnnecessaryVoices 不抛错', () => {
    const s = new Stream(); s.append(new Note('C4'))
    expect(() => s.flattenUnnecessaryVoices(false)).not.toThrow()
  })
  it('expandRepeats 不抛错', () => {
    const s = new Stream(); s.append(new Note('C4'))
    expect(() => s.expandRepeats()).not.toThrow()
  })
})
describe('replaceDerived', () => {
  it('不抛错', () => {
    const s = new Stream(); const n1 = new Note('C4'); s.append(n1)
    expect(() => s.replaceDerived(n1, new Note('D4'))).not.toThrow()
  })
})
describe('consolidateRests/removeConsecutiveRests', () => {
  it('consolidateRests', () => {
    const s = new Stream()
    s.append(new Rest({ duration: 1 })); s.append(new Rest({ duration: 1 }))
    expect(() => s.consolidateRests()).not.toThrow()
    // consolidateRests 合并后应该只剩 1 个 Rest
    expect(s.getElementsByClass(Rest).length).toBe(1)
  })
  it('removeConsecutiveRests', () => {
    const s = new Stream()
    s.append(new Rest({ duration: 1 })); s.append(new Rest({ duration: 1 }))
    expect(() => s.removeConsecutiveRests()).not.toThrow()
    expect(s.getElementsByClass(Rest).length).toBe(1)
  })
})
describe('metronomeMarkBoundaries', () => {
  it('返回数组', () => {
    const s = new Stream(); s.append(new Note('C4'))
    expect(Array.isArray(s.metronomeMarkBoundaries())).toBe(true)
  })
})
describe('containerInHierarchy', () => {
  it('找元素所在 Stream', () => {
    const s = new Stream(); const n = new Note('C4'); s.append(n)
    expect(s.containerInHierarchy(n)).toBe(s)
  })
})
describe('toSoundingPitch/toWrittenPitch/atSoundingPitch', () => {
  it('不抛错', () => {
    const s = new Stream(); s.append(new Note('C4'))
    expect(() => s.toSoundingPitch({ inPlace: true })).not.toThrow()
    expect(() => s.toWrittenPitch({ inPlace: true })).not.toThrow()
    expect(typeof s.atSoundingPitch).toBe('boolean')
  })
})
describe('makeMeasures/makeTies', () => {
  it('makeMeasures 不抛错', () => {
    const s = new Stream(); s.append(new TimeSignature({ beats: 4, beatType: 4 }))
    s.append(new Note('C4', { duration: 4 }))
    expect(() => s.makeMeasures()).not.toThrow()
  })
  it('makeTies 不抛错', () => {
    const s = new Stream(); s.append(new Note('C4'))
    expect(() => s.makeTies()).not.toThrow()
  })
})
describe('findNextElementNotCoincident', () => {
  it('找下一个不同 offset 元素', () => {
    const s = new Stream()
    s.insert(0, new Note('C4')); s.insert(0, new Note('E4')); s.insert(1, new Note('G4'))
    const el = s.findNextElementNotCoincident(0, 0)
    expect(el).toBeDefined()
    expect(el!.offset).toBe(1)
  })
})
describe('beatAndMeasureFromOffset', () => {
  it('返回 [beat, measure]', () => {
    const s = new Stream()
    const m = new Measure(); m.number = 1
    m.timeSignature = new TimeSignature({ beats: 4, beatType: 4 })
    s.append(m as never)
    const [beat, measure] = s.beatAndMeasureFromOffset(0)
    expect(typeof beat).toBe('number')
  })
})
describe('duration getter', () => {
  it('返回 Duration', () => {
    const s = new Stream(); s.append(new Note('C4', { duration: 2 }))
    expect(s.duration.quarterLength.toNumber()).toBe(2)
  })
})
describe('lyricsDict', () => {
  it('别名 lyrics()', () => {
    const s = new Stream()
    const n = new Note('C4')
    n.lyrics = [new Lyric({ text: 'hi', number: 1 })]
    s.append(n)
    expect(s.lyricsDict[1]).toEqual(['hi'])
  })
})
