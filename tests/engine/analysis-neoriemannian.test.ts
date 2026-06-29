import { describe, it, expect } from 'vitest'
import { Chord } from '@engine/chord/Chord'
import { L, P, R, isNeoR, LRPException } from '@engine/analysis/neoRiemannian'

/**
 * Neo-Riemannian 变换测试（对照 analysis/neoRiemannian.py）。
 */

describe('Neo-Riemannian L/P/R 变换', () => {
  it('L: C major → E minor', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    const result = L(c)
    const pcs = result.pitches.map(p => p.pitchClass).sort((a, b) => a - b)
    expect(pcs).toEqual([4, 7, 11])
  })

  it('L: A minor → F major', () => {
    const c = new Chord(['A4', 'C5', 'E5'])
    const result = L(c)
    const pcs = result.pitches.map(p => p.pitchClass).sort((a, b) => a - b)
    expect(pcs).toEqual([0, 5, 9])
  })

  it('P: C major → C minor', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    const result = P(c)
    const pcs = result.pitches.map(p => p.pitchClass).sort((a, b) => a - b)
    expect(pcs).toEqual([0, 3, 7])
  })

  it('P: C minor → C major', () => {
    const c = new Chord(['C4', 'E-4', 'G4'])
    const result = P(c)
    const pcs = result.pitches.map(p => p.pitchClass).sort((a, b) => a - b)
    expect(pcs).toEqual([0, 4, 7])
  })

  it('R: C major → A minor', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    const result = R(c)
    const pcs = result.pitches.map(p => p.pitchClass).sort((a, b) => a - b)
    expect(pcs).toEqual([0, 4, 9])
  })

  it('R: A minor → C major', () => {
    const c = new Chord(['A4', 'C5', 'E5'])
    const result = R(c)
    const pcs = result.pitches.map(p => p.pitchClass).sort((a, b) => a - b)
    expect(pcs).toEqual([0, 4, 7])
  })

  it('非三和弦抛异常', () => {
    const c = new Chord(['C4', 'D4', 'E4'])
    expect(() => L(c)).toThrow(LRPException)
    expect(() => P(c)).toThrow(LRPException)
    expect(() => R(c)).toThrow(LRPException)
  })

  it('非三和弦 raiseException=false 返回原和弦', () => {
    const c = new Chord(['C4', 'D4', 'E4'])
    const result = L(c, false)
    expect(result).toBe(c)
  })

  it('isNeoR: C major 和 A minor 通过 R 关联', () => {
    const c1 = new Chord(['C4', 'E4', 'G4'])
    const c2 = new Chord(['A4', 'C5', 'E5'])
    const result = isNeoR(c1, c2)
    expect(result).toBe('R')
  })

  it('isNeoR: C major 和 C minor 通过 P 关联', () => {
    const c1 = new Chord(['C4', 'E4', 'G4'])
    const c2 = new Chord(['C4', 'E-4', 'G4'])
    const result = isNeoR(c1, c2)
    expect(result).toBe('P')
  })

  it('isNeoR: 不相关的和弦返回 null', () => {
    const c1 = new Chord(['C4', 'E4', 'G4'])
    const c2 = new Chord(['F#4', 'A4', 'C#5'])
    const result = isNeoR(c1, c2)
    expect(result).toBeNull()
  })
})
