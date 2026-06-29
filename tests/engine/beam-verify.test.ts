import { describe, it, expect } from 'vitest'
import { makeBeams } from '@engine/stream/makeNotation'
import { Measure } from '@engine/stream/measure'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'

/**
 * 对照 `meter.TimeSignature.getBeams` 的真实输出验证 makeBeams。
 * 期望值来自 Python 直接运行结果。
 */

interface CaseExpect {
  type: string
  dir?: string
  number?: number
}

/** 把一个音符的 beams 压成 '1/start' / '2/partial/right' / null 字符串形式（对齐 repr）。 */
function beamRepr(beams: Array<{ type?: string; direction?: string; number?: number }>): string {
  return beams
    .map(b => {
      const n = b.number
      const t = b.type ?? 'None'
      return b.direction ? `${n}/${t}/${b.direction}` : `${n}/${t}`
    })
    .join('/')
}

function runCase(tsStr: string, durTypes: string[]): (string | null)[] {
  const [beats, beatType] = tsStr.split('/').map(Number)
  const ts = new TimeSignature({ beats, beatType })
  const m = new Measure()
  m.number = 1
  let offset = 0
  const qlFor: Record<string, number> = {
    quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125, half: 2,
  }
  for (const dt of durTypes) {
    if (dt === 'rest') {
      m.insert(offset, new Rest({ duration: 0.5 }))
    } else {
      m.insert(offset, new Note('C4', { duration: qlFor[dt] }))
    }
    offset += dt === 'rest' ? 0.5 : qlFor[dt]
  }
  makeBeams([m], ts)
  const notes = [...m.elements].filter(e => e.classes.includes('GeneralNote') || e.classes.includes('Note') || e.classes.includes('Rest'))
  // map back to durTypes order
  const result: (string | null)[] = []
  const sorted = [...m.elements].sort((a, b) => a.offset - b.offset)
  let ti = 0
  for (const e of sorted) {
    const isRest = (e as unknown as { isRest?: boolean }).isRest
    if (isRest === undefined) continue
    if (durTypes[ti] === 'rest') {
      result.push(null) // rests → null in reference output
    } else {
      const beams = (e as unknown as { beams: Array<{ type?: string; direction?: string; number?: number }> }).beams
      result.push(beams && beams.length > 0 ? beamRepr(beams) : null)
    }
    ti++
  }
  return result
}

describe('makeBeams', () => {
  it('4/4 8×eighth', () => {
    const r = runCase('4/4', ['eighth','eighth','eighth','eighth','eighth','eighth','eighth','eighth'])
    expect(r).toEqual(['1/start','1/stop','1/start','1/stop','1/start','1/stop','1/start','1/stop'])
  })
  it('4/4 8×16th', () => {
    const r = runCase('4/4', ['16th','16th','16th','16th','16th','16th','16th','16th'])
    expect(r).toEqual([
      '1/start/2/start',
      '1/continue/2/stop',
      '1/continue/2/start',
      '1/stop/2/stop',
      '1/start/2/start',
      '1/continue/2/stop',
      '1/continue/2/start',
      '1/stop/2/stop',
    ])
  })
  it('4/4 16th,16th,eighth,eighth', () => {
    const r = runCase('4/4', ['16th','16th','eighth','eighth'])
    // 参考输出（measureStartOffset 影响）：首尾各一组
    expect(r).toEqual(['1/start/2/start','1/stop/2/stop','1/start','1/stop'])
  })
  it('4/4 eighth,eighth,eighth,quarter (末尾孤立 eighth → null)', () => {
    const r = runCase('4/4', ['eighth','eighth','eighth','quarter'])
    // 参考：首 eighth 因 measureStartOffset 落在拍外 → null，后两个成组
    expect(r).toEqual([null, '1/start', '1/stop', null])
  })
  it('6/8 6×eighth', () => {
    const r = runCase('6/8', ['eighth','eighth','eighth','eighth','eighth','eighth'])
    expect(r).toEqual(['1/start','1/continue','1/stop','1/start','1/continue','1/stop'])
  })
  it('6/8 6×16th', () => {
    const r = runCase('6/8', ['16th','16th','16th','16th','16th','16th'])
    expect(r).toEqual([
      '1/start/2/start','1/continue/2/continue','1/continue/2/continue',
      '1/continue/2/continue','1/continue/2/continue','1/stop/2/stop',
    ])
  })
  it('3/4 6×eighth', () => {
    const r = runCase('3/4', ['eighth','eighth','eighth','eighth','eighth','eighth'])
    expect(r).toEqual(['1/start','1/stop','1/start','1/stop','1/start','1/stop'])
  })
  it('2/4 4×16th', () => {
    const r = runCase('2/4', ['16th','16th','16th','16th'])
    expect(r).toEqual(['1/start/2/start','1/continue/2/stop','1/continue/2/start','1/stop/2/stop'])
  })
  // partial beams
  it('4/4 eighth,16th,16th', () => {
    const r = runCase('4/4', ['eighth','16th','16th'])
    expect(r).toEqual(['1/start','1/continue/2/start','1/stop/2/stop'])
  })
  it('4/4 16th,16th,eighth', () => {
    const r = runCase('4/4', ['16th','16th','eighth'])
    expect(r).toEqual(['1/start/2/start','1/continue/2/stop','1/stop'])
  })
  it('4/4 16th,16th,16th,eighth (partial/right)', () => {
    const r = runCase('4/4', ['16th','16th','16th','eighth'])
    // 参考：首 16th 因 measureStartOffset → null
    expect(r).toEqual([null, '1/start/2/start', '1/continue/2/stop', '1/stop'])
  })
  it('4/4 eighth,16th,16th,eighth', () => {
    const r = runCase('4/4', ['eighth','16th','16th','eighth'])
    // 参考：首 eighth 因 measureStartOffset → null
    expect(r).toEqual([null, '1/start/2/start', '1/continue/2/stop', '1/stop'])
  })
  it('4/4 eighth,16th,eighth (partial/right)', () => {
    const r = runCase('4/4', ['eighth','16th','eighth'])
    // 参考：首 eighth 因 measureStartOffset → null
    expect(r).toEqual([null, '1/start/2/partial/right', '1/stop'])
  })
  // rests break beams (getBeams on a Measure)
  it('4/4 eighth,eighth,eighth,rest,eighth,eighth', () => {
    const r = runCase('4/4', ['eighth','eighth','eighth','rest','eighth','eighth'])
    expect(r).toEqual(['1/start','1/stop', null, null, '1/start','1/stop'])
  })
  it('4/4 eighth,eighth,rest,eighth,eighth (末尾 eighth 落在拍尾且前接 null→清空)', () => {
    const r = runCase('4/4', ['eighth','eighth','rest','eighth','eighth'])
    // 参考：前两个 eighth 因 measureStartOffset → null，后两个成组
    expect(r).toEqual([null, null, null, '1/start', '1/stop'])
  })
  // single eighth surrounded by non-beamable
  it('4/4 quarter,eighth,quarter (sandwiched→null)', () => {
    const r = runCase('4/4', ['quarter','eighth','quarter'])
    expect(r).toEqual([null, null, null])
  })
  it('4/4 eighth,quarter,eighth (both isolated→null)', () => {
    const r = runCase('4/4', ['eighth','quarter','eighth'])
    expect(r).toEqual([null, null, null])
  })
  // 32nd
  it('4/4 8×32nd', () => {
    const r = runCase('4/4', ['32nd','32nd','32nd','32nd','32nd','32nd','32nd','32nd'])
    expect(r).toEqual([
      '1/start/2/start/3/start',
      '1/continue/2/continue/3/continue',
      '1/continue/2/continue/3/continue',
      '1/continue/2/stop/3/stop',
      '1/continue/2/start/3/start',
      '1/continue/2/continue/3/continue',
      '1/continue/2/continue/3/continue',
      '1/stop/2/stop/3/stop',
    ])
  })
  it('4/4 16th,32nd,32nd,16th', () => {
    const r = runCase('4/4', ['16th','32nd','32nd','16th'])
    // 参考：一组，2 和 3 层有变化
    expect(r).toEqual([
      '1/start/2/start',
      '1/continue/2/continue/3/start',
      '1/continue/2/continue/3/stop',
      '1/stop/2/stop',
    ])
  })
})
