import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { Chord } from '@engine/chord/Chord'
import { ScoreReduction, PartReduction } from '@engine/analysis/reduction'

/**
 * Reduction 分析模块测试（对照 analysis/reduction.py）。
 */

describe('PartReduction', () => {
  it('getWeights 返回每个音符的时值权重', () => {
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Note('D4', { duration: 2 }))
    p.append(new Note('E4', { duration: 0.5 }))
    const pr = new PartReduction(p)
    const weights = pr.getWeights()
    expect(weights).toHaveLength(3)
    expect(weights[0].weight).toBe(1)
    expect(weights[1].weight).toBe(2)
    expect(weights[2].weight).toBe(0.5)
  })

  it('getExtremePitches 返回最高和最低音', () => {
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Note('A5', { duration: 1 }))
    p.append(new Note('E4', { duration: 1 }))
    const pr = new PartReduction(p)
    const extremes = pr.getExtremePitches()
    expect(extremes).toBeDefined()
    expect(extremes!.minMidi).toBe(60)  // C4
    expect(extremes!.maxMidi).toBe(81)  // A5
  })

  it('空声部返回 undefined', () => {
    const p = new Part({ id: 'P1' })
    const pr = new PartReduction(p)
    expect(pr.getExtremePitches()).toBeUndefined()
  })
})

describe('ScoreReduction', () => {
  it('reduce 不抛异常', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const sr = new ScoreReduction()
    sr.score = s
    // reduce 在无 specification 时应安全返回
    expect(() => sr.reduce()).not.toThrow()
  })
})
