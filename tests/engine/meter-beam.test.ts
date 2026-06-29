import { describe, it, expect } from 'vitest'
import { TimeSignature } from '@engine/meter/TimeSignature'
import type { I_BeamSrcElement } from '@engine/meter/TimeSignature'

/**
 * TimeSignature beam 行为验证，对齐 meter/base.py。
 * 验证 beamSequence 结构与 getBeams 输出。
 */
describe('TimeSignature beamSequence 结构', () => {
  it('4/4 → {{1/8+1/8}×4}', () => {
    const ts = new TimeSignature('4/4')
    expect(ts.beamSequence.toString()).toBe('{{1/8+1/8}+{1/8+1/8}+{1/8+1/8}+{1/8+1/8}}')
    expect(ts.beamSequence.getLevel(0).toString()).toBe('{1/4+1/4+1/4+1/4}')
    expect(ts.beamSequence.getLevel(1).toString()).toBe('{1/8+1/8+1/8+1/8+1/8+1/8+1/8+1/8}')
  })

  it('6/8 → {3/8+3/8}', () => {
    const ts = new TimeSignature('6/8')
    expect(ts.beamSequence.toString()).toBe('{3/8+3/8}')
    expect(ts.beamSequence.getLevel(0).toString()).toBe('{3/8+3/8}')
  })

  it('7/8 → {2/8+2/8+3/8}', () => {
    const ts = new TimeSignature('7/8')
    expect(ts.beamSequence.toString()).toBe('{2/8+2/8+3/8}')
  })

  it('5/8 → {2/8+3/8}', () => {
    const ts = new TimeSignature('5/8')
    expect(ts.beamSequence.toString()).toBe('{2/8+3/8}')
  })

  it('3/4 → {{1/8+1/8}×3}', () => {
    const ts = new TimeSignature('3/4')
    expect(ts.beamSequence.toString()).toBe('{{1/8+1/8}+{1/8+1/8}+{1/8+1/8}}')
  })

  it('2/4 → {{1/8+1/8}×2}', () => {
    const ts = new TimeSignature('2/4')
    expect(ts.beamSequence.toString()).toBe('{{1/8+1/8}+{1/8+1/8}}')
  })

  it('4/4 offsetToSpan level0', () => {
    const ts = new TimeSignature('4/4')
    const lvl0 = ts.beamSequence.getLevel(0)
    expect(toN(lvl0.offsetToSpan(0.5)[0])).toBe(0)
    expect(toN(lvl0.offsetToSpan(0.5)[1])).toBe(1.0)
  })

  it('4/4 offsetToSpan level1', () => {
    const ts = new TimeSignature('4/4')
    const lvl1 = ts.beamSequence.getLevel(1)
    expect(toN(lvl1.offsetToSpan(0.5)[0])).toBe(0.5)
    expect(toN(lvl1.offsetToSpan(0.5)[1])).toBe(1.0)
  })
})

describe('TimeSignature getBeams', () => {
  // 6/8: 6 个 eighth → start/continue/stop ×2
  it('6/8 six eighths → 3+3 beamed groups', () => {
    const ts = new TimeSignature('6/8')
    const src: I_BeamSrcElement[] = []
    for (let i = 0; i < 6; i++) {
      src.push({ offset: i * 0.5, quarterLength: 0.5, durType: 'eighth', beamable: true })
    }
    const beams = ts.getBeams(src)
    expect(beams.length).toBe(6)
    expect(beamStr(beams[0])).toBe('1/start')
    expect(beamStr(beams[1])).toBe('1/continue')
    expect(beamStr(beams[2])).toBe('1/stop')
    expect(beamStr(beams[3])).toBe('1/start')
    expect(beamStr(beams[4])).toBe('1/continue')
    expect(beamStr(beams[5])).toBe('1/stop')
  })

  // 4/4: 8 个 eighth → 每拍 start/stop
  it('4/4 eight eighths → 4 groups of 2', () => {
    const ts = new TimeSignature('4/4')
    const src: I_BeamSrcElement[] = []
    for (let i = 0; i < 8; i++) {
      src.push({ offset: i * 0.5, quarterLength: 0.5, durType: 'eighth', beamable: true })
    }
    const beams = ts.getBeams(src)
    expect(beamStr(beams[0])).toBe('1/start')
    expect(beamStr(beams[1])).toBe('1/stop')
    expect(beamStr(beams[2])).toBe('1/start')
    expect(beamStr(beams[3])).toBe('1/stop')
    expect(beamStr(beams[4])).toBe('1/start')
    expect(beamStr(beams[5])).toBe('1/stop')
    expect(beamStr(beams[6])).toBe('1/start')
    expect(beamStr(beams[7])).toBe('1/stop')
  })

  // 4/4: 8 个 16th → 4 组，每组 start/continue/stop（2层）
  it('4/4 sixteen 16ths → 4 groups, 2-level beams', () => {
    const ts = new TimeSignature('4/4')
    const src: I_BeamSrcElement[] = []
    for (let i = 0; i < 8; i++) {
      src.push({ offset: i * 0.25, quarterLength: 0.25, durType: '16th', beamable: true })
    }
    const beams = ts.getBeams(src)
    // 第 0 个：layer1 start, layer2 start
    expect(beamStr(beams[0])).toBe('1/start/2/start')
    expect(beamStr(beams[1])).toBe('1/continue/2/stop')
    expect(beamStr(beams[2])).toBe('1/continue/2/start')
    expect(beamStr(beams[3])).toBe('1/stop/2/stop')
  })

  // 4/4: quarter+eighth+eighth+... → 无连杠（quarter 不可连杠）
  it('4/4 quarter-eighth mix → no beams', () => {
    const ts = new TimeSignature('4/4')
    const src: I_BeamSrcElement[] = [
      { offset: 0, quarterLength: 1, durType: 'quarter', beamable: true },
      { offset: 1, quarterLength: 0.5, durType: 'eighth', beamable: true },
      { offset: 1.5, quarterLength: 1, durType: 'quarter', beamable: true },
      { offset: 2.5, quarterLength: 0.5, durType: 'eighth', beamable: true },
    ]
    const beams = ts.getBeams(src)
    expect(beams.every(b => b === null)).toBe(true)
  })

  // 6/8: quarter+eighth+eighth → 无连杠（参考 docstring）
  it('6/8 quarter-eighth-eighth → no beams (v7 fix)', () => {
    const ts = new TimeSignature('6/8')
    const src: I_BeamSrcElement[] = [
      { offset: 0, quarterLength: 1, durType: 'quarter', beamable: true },
      { offset: 1, quarterLength: 0.5, durType: 'eighth', beamable: true },
      { offset: 1.5, quarterLength: 0.5, durType: 'eighth', beamable: true },
    ]
    const beams = ts.getBeams(src)
    expect(beams.every(b => b === null)).toBe(true)
  })

  // 2/2 弱起：5 个 eighth，measureStartOffset=1.5
  it('2/2 pickup (offset 1.5) → first null then beam', () => {
    const ts = new TimeSignature('2/2')
    const src: I_BeamSrcElement[] = []
    for (let i = 0; i < 5; i++) {
      src.push({ offset: i * 0.5, quarterLength: 0.5, durType: 'eighth', beamable: true })
    }
    const beams = ts.getBeams(src, 1.5)
    expect(beams[0]).toBeNull()
    expect(beamStr(beams[1])).toBe('1/start')
    expect(beamStr(beams[2])).toBe('1/continue')
    expect(beamStr(beams[3])).toBe('1/continue')
    expect(beamStr(beams[4])).toBe('1/stop')
  })
})

function beamStr(b: unknown): string {
  if (b === null || b === undefined) return 'null'
  const beams = b as { beamsList: Array<{ number?: number; type?: string; direction?: string }> }
  return beams.beamsList
    .map(bb => `${bb.number}/${bb.type}${bb.direction ? '' : ''}`)
    .join('/')
}

function toN(x: number | { toNumber(): number }): number {
  return typeof x === 'number' ? x : x.toNumber()
}
