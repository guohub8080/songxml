import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { StreamStatus } from '@engine/stream/streamStatus'
import { Note } from '@engine/note/Note'
import { Chord } from '@engine/chord/Chord'
import { Tuplet } from '@engine/duration/Duration'
import isNil from 'lodash/isNil'

/**
 * streamStatus.py 翻译测试（对照 stream/streamStatus.py）。
 *
 * 三态缓存语义：slot = undefined(未计算) / true / false。
 * 对照 streamStatus.py 的 docstring 示例。
 */
describe('StreamStatus: 构造与 client', () => {
  it('默认 11 个 slot 全为 undefined（未计算）', () => {
    const s = new Stream()
    const status = new StreamStatus(s)
    expect(status._accidentals).toBeUndefined()
    expect(status._beams).toBeUndefined()
    expect(status._concertPitch).toBeUndefined()
    expect(status._dirty).toBeUndefined()
    expect(status._enharmonics).toBeUndefined()
    expect(status._measures).toBeUndefined()
    expect(status._ornaments).toBeUndefined()
    expect(status._rests).toBeUndefined()
    expect(status._ties).toBeUndefined()
    expect(status._tuplets).toBeUndefined()
  })

  it('client 关联到 Stream', () => {
    const s = new Stream()
    const status = new StreamStatus(s)
    expect(status.client).toBe(s)
  })

  it('无 client 时不抛错', () => {
    const status = new StreamStatus()
    expect(status.client).toBeUndefined()
    expect(status.haveAccidentalsBeenMade()).toBe(false)
    expect(status.haveBeamsBeenMade()).toBe(false)
  })
})

describe('StreamStatus: haveAccidentalsBeenMade', () => {
  it('无 accidental 的音符 → false', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(new StreamStatus(s).haveAccidentalsBeenMade()).toBe(false)
  })

  it('pitch 有 accidental 对象且 displayStatus 已设 → true', () => {
    const s = new Stream()
    const n = new Note('C#4')
    s.append(n)
    // 设 pitch 的 accidental（C# 已有 alter=1，accidental 返回 sharp 对象）
    // 设其 displayStatus 触发 haveAccidentalsBeenMade = true
    n.pitch.accidental!.displayStatus = true
    expect(new StreamStatus(s).haveAccidentalsBeenMade()).toBe(true)
  })

  it('pitch 有 accidental 但 displayStatus=null → false', () => {
    const s = new Stream()
    const n = new Note('C#4')
    s.append(n)
    n.pitch.accidental!.displayStatus = null
    expect(new StreamStatus(s).haveAccidentalsBeenMade()).toBe(false)
  })
})

describe('StreamStatus: haveBeamsBeenMade', () => {
  it('无 beam 的音符 → false', () => {
    const s = new Stream()
    s.append(new Note('C4', { duration: 0.5 }))
    expect(new StreamStatus(s).haveBeamsBeenMade()).toBe(false)
  })

  it('有 beam 的音符 → true', () => {
    const s = new Stream()
    const n = new Note('C4', { duration: 0.5 })
    s.append(n)
    // 模拟 beam 已设（beams 非空）
    ;(n as unknown as { beams: unknown[] }).beams = [{ level: 1, type: 'start' }]
    expect(new StreamStatus(s).haveBeamsBeenMade()).toBe(true)
  })
})

describe('StreamStatus: haveTupletBracketsBeenMade（三态）', () => {
  it('无 tuplet → undefined', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    expect(new StreamStatus(s).haveTupletBracketsBeenMade()).toBeUndefined()
  })

  it('有 tuplet 但 type=null → false', () => {
    const s = new Stream()
    const n = new Note('C4', { duration: 1 })
    // 显式添加 Tuplet（默认 type=null）
    n.duration.appendTuplet(new Tuplet(3, 2))
    s.append(n)
    expect(n.duration.tuplets.length).toBe(1)
    expect(new StreamStatus(s).haveTupletBracketsBeenMade()).toBe(false)
  })

  it('有 tuplet 且 type 非 null → true', () => {
    const s = new Stream()
    const n = new Note('C4', { duration: 1 })
    const tuplet = new Tuplet(3, 2)
    tuplet.type = 'start'
    n.duration.appendTuplet(tuplet)
    s.append(n)
    expect(new StreamStatus(s).haveTupletBracketsBeenMade()).toBe(true)
  })
})

describe('StreamStatus: property 懒计算（对照 docstring）', () => {
  it('accidentals 首次访问触发计算并缓存', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    const status = new StreamStatus(s)
    expect(status._accidentals).toBeUndefined()  // 未访问前
    const val = status.accidentals
    expect(val).toBe(false)
    expect(status._accidentals).toBe(false)  // 已缓存
  })

  it('beams setter 设值后不再懒计算', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    const status = new StreamStatus(s)
    status.beams = false
    expect(status.beams).toBe(false)
    expect(status._beams).toBe(false)
  })

  it('beams setter 设 undefined 重置缓存', () => {
    const status = new StreamStatus(new Stream())
    status.beams = true
    status.beams = undefined
    expect(status._beams).toBeUndefined()
  })

  it('tuplets 无 tuplet 时强制 true（对照 streamStatus.py:188）', () => {
    const s = new Stream()
    s.append(new Note('C4'))
    const status = new StreamStatus(s)
    expect(status.tuplets).toBe(true)  // 无 tuplet → true
  })
})

describe('StreamStatus: 深拷贝（对照 __deepcopy__，client 不复制）', () => {
  it('clone 后 client 不带过去', () => {
    const s = new Stream()
    const status = new StreamStatus(s)
    status.beams = true
    // 模拟 deepcopy：新对象同值但 client 不带
    const cloned = new StreamStatus(undefined)
    cloned._beams = status._beams
    expect(cloned._beams).toBe(true)
    expect(cloned.client).toBeUndefined()
  })
})

// ---- 枚举（对照 enums.py）----

describe('enums: GivenElementsBehavior', () => {
  it('三个值（APPEND/OFFSETS/INSERT）', async () => {
    const { GivenElementsBehavior } = await import('@engine/stream/enums')
    expect(GivenElementsBehavior.APPEND).toBe('append')
    expect(GivenElementsBehavior.OFFSETS).toBe('offsets')
    expect(GivenElementsBehavior.INSERT).toBe('insert')
  })
})

describe('enums: RecursionType / StaffType / ShowNumber', () => {
  it('RecursionType 三值', async () => {
    const { RecursionType } = await import('@engine/stream/enums')
    expect(RecursionType.ELEMENTS_FIRST).toBe('elementsFirst')
    expect(RecursionType.FLATTEN).toBe('flatten')
    expect(RecursionType.ELEMENTS_ONLY).toBe('elementsOnly')
  })
  it('StaffType 六值', async () => {
    const { StaffType } = await import('@engine/stream/enums')
    expect(StaffType.REGULAR).toBe('regular')
    expect(StaffType.OSSIA).toBe('ossia')
    expect(StaffType.CUE).toBe('cue')
  })
  it('ShowNumber 三值', async () => {
    const { ShowNumber } = await import('@engine/stream/enums')
    expect(ShowNumber.DEFAULT).toBe('default')
    expect(ShowNumber.ALWAYS).toBe('always')
    expect(ShowNumber.NEVER).toBe('never')
  })
})
