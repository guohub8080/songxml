import { describe, it, expect } from 'vitest'
import { TimeSignature } from '@engine/meter/TimeSignature'

describe('TimeSignature 补全', () => {
  it('构造 from config', () => {
    const ts = new TimeSignature({ beats: 4, beatType: 4 })
    expect(ts.numerator).toBe(4)
    expect(ts.denominator).toBe(4)
    expect(ts.ratioString).toBe('4/4')
  })

  it('构造 from string 3/4', () => {
    const ts = new TimeSignature('3/4')
    expect(ts.numerator).toBe(3)
    expect(ts.denominator).toBe(4)
    expect(ts.ratioString).toBe('3/4')
  })

  it('构造 from c (common)', () => {
    const ts = new TimeSignature('c')
    expect(ts.numerator).toBe(4)
    expect(ts.denominator).toBe(4)
    expect(ts.symbol).toBe('common')
  })

  it('构造 from cut', () => {
    const ts = new TimeSignature('cut')
    expect(ts.numerator).toBe(2)
    expect(ts.denominator).toBe(2)
    expect(ts.symbol).toBe('cut')
  })

  it('measureQuarterLength 4/4 → 4', () => {
    expect(new TimeSignature({ beats: 4, beatType: 4 }).measureQuarterLength.toNumber()).toBe(4)
  })
  it('measureQuarterLength 6/8 → 3', () => {
    expect(new TimeSignature({ beats: 6, beatType: 8 }).measureQuarterLength.toNumber()).toBe(3)
  })
  it('measureQuarterLength 3/4 → 3', () => {
    expect(new TimeSignature({ beats: 3, beatType: 4 }).measureQuarterLength.toNumber()).toBe(3)
  })

  it('beatCount 4/4 → 4', () => {
    expect(new TimeSignature({ beats: 4, beatType: 4 }).beatCount).toBe(4)
  })
  it('beatCount 6/8 → 2 (compound)', () => {
    expect(new TimeSignature({ beats: 6, beatType: 8 }).beatCount).toBe(2)
  })
  it('beatCount 9/8 → 3', () => {
    expect(new TimeSignature({ beats: 9, beatType: 8 }).beatCount).toBe(3)
  })

  it('isCompound 6/8 → true', () => {
    expect(new TimeSignature({ beats: 6, beatType: 8 }).isCompound).toBe(true)
  })
  it('isCompound 4/4 → false', () => {
    expect(new TimeSignature({ beats: 4, beatType: 4 }).isCompound).toBe(false)
  })
  it('isCompound 3/4 → false', () => {
    expect(new TimeSignature({ beats: 3, beatType: 4 }).isCompound).toBe(false)
  })

  it('beatDuration 4/4 → quarter (1.0)', () => {
    expect(new TimeSignature({ beats: 4, beatType: 4 }).beatDuration.quarterLength.toNumber()).toBe(1)
  })
  it('beatDuration 6/8 → dotted quarter (1.5)', () => {
    expect(new TimeSignature({ beats: 6, beatType: 8 }).beatDuration.quarterLength.toNumber()).toBe(1.5)
  })

  it('beatCountName', () => {
    expect(new TimeSignature({ beats: 4, beatType: 4 }).beatCountName).toBe('Quadruple')
    expect(new TimeSignature({ beats: 3, beatType: 4 }).beatCountName).toBe('Triple')
    expect(new TimeSignature({ beats: 2, beatType: 4 }).beatCountName).toBe('Duple')
  })

  it('barDuration', () => {
    const ts = new TimeSignature({ beats: 4, beatType: 4 })
    expect(ts.barDuration.quarterLength.toNumber()).toBe(4)
  })

  it('ratioEqual', () => {
    const ts1 = new TimeSignature({ beats: 3, beatType: 4 })
    const ts2 = new TimeSignature({ beats: 3, beatType: 4 })
    const ts3 = new TimeSignature({ beats: 4, beatType: 4 })
    expect(ts1.ratioEqual(ts2)).toBe(true)
    expect(ts1.ratioEqual(ts3)).toBe(false)
    expect(ts1.ratioEqual(undefined)).toBe(false)
  })

  it('toString', () => {
    expect(new TimeSignature({ beats: 3, beatType: 4 }).toString()).toContain('3/4')
  })

  it('beatOffsets 4/4 → [0,1,2,3]', () => {
    expect(new TimeSignature({ beats: 4, beatType: 4 }).beatOffsets).toEqual([0, 1, 2, 3])
  })
  it('beatOffsets 3/4 → [0,1,2]', () => {
    expect(new TimeSignature({ beats: 3, beatType: 4 }).beatOffsets).toEqual([0, 1, 2])
  })
  it('beatOffsets 6/8 → [0,1.5]（复合拍，附点四分为一拍）', () => {
    expect(new TimeSignature({ beats: 6, beatType: 8 }).beatOffsets).toEqual([0, 1.5])
  })

  it('getBeatNumberOfOffset 4/4: offset 2.5 → 第2拍', () => {
    const ts = new TimeSignature({ beats: 4, beatType: 4 })
    expect(ts.getBeatNumberOfOffset(2.5)).toBe(2)
    expect(ts.getBeatNumberOfOffset(0)).toBe(0)
    expect(ts.getBeatNumberOfOffset(3.9)).toBe(3)
  })

  it('getBeatStartOffset 4/4: offset 2.5 → 2', () => {
    const ts = new TimeSignature({ beats: 4, beatType: 4 })
    expect(ts.getBeatStartOffset(2.5)).toBe(2)
    expect(ts.getBeatStartOffset(1.99)).toBe(1)
  })

  it('getBeatNumberOfOffset 6/8: offset 1.6 → 第1拍', () => {
    const ts = new TimeSignature({ beats: 6, beatType: 8 })
    expect(ts.getBeatNumberOfOffset(1.6)).toBe(1)
    expect(ts.getBeatNumberOfOffset(0.5)).toBe(0)
  })
})
