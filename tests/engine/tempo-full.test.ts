import { describe, it, expect } from 'vitest'
import { MetronomeMark, TempoException } from '@engine/tempo/MetronomeMark'

describe('MetronomeMark 补全', () => {
  it('number 设置', () => {
    const mm = new MetronomeMark({ number: 120 })
    expect(mm.number).toBe(120)
    expect(mm.bpm).toBe(120)
  })

  it('numberImplicit: number 直接设 → false', () => {
    const mm = new MetronomeMark({ number: 120 })
    expect(mm.numberImplicit).toBe(false)
  })

  it('text 推 number: adagio → 56', () => {
    const mm = new MetronomeMark({ text: 'adagio' })
    expect(mm.number).toBe(56)
    expect(mm.numberImplicit).toBe(true)
  })

  it('number 推 text: 120 → allegro', () => {
    const mm = new MetronomeMark({ number: 120 })
    expect(mm.text).toBe('allegro')
    expect(mm.textImplicit).toBe(true)
  })

  it('number 推 text: 168 → presto', () => {
    const mm = new MetronomeMark({ number: 168 })
    expect(mm.text).toBe('presto')
  })

  it('number setter 更新 implicit', () => {
    const mm = new MetronomeMark({ text: 'adagio' })
    mm.number = 90
    expect(mm.numberImplicit).toBe(false)
  })

  it('text setter 更新 implicit', () => {
    const mm = new MetronomeMark({ number: 120 })
    mm.text = 'medium fast'
    expect(mm.textImplicit).toBe(false)
  })

  it('referent 默认 quarter', () => {
    const mm = new MetronomeMark({ number: 120 })
    expect(mm.referent.quarterLength.toNumber()).toBe(1)
    expect(mm.beatUnit).toBe('quarter')
  })

  it('beatUnit=half → referent ql=2', () => {
    const mm = new MetronomeMark({ number: 60, beatUnit: 'half' })
    expect(mm.referent.quarterLength.toNumber()).toBe(2)
    expect(mm.beatUnit).toBe('half')
  })

  it('getQuarterBPM quarter=120 → 120', () => {
    const mm = new MetronomeMark({ number: 120 })
    expect(mm.getQuarterBPM()).toBe(120)
  })

  it('getQuarterBPM half=60 → 120', () => {
    const mm = new MetronomeMark({ number: 60, beatUnit: 'half' })
    expect(mm.getQuarterBPM()).toBe(120)
  })

  it('getQuarterBPM eighth=240 → 120', () => {
    const mm = new MetronomeMark({ number: 240, beatUnit: 'eighth' })
    expect(mm.getQuarterBPM()).toBe(120)
  })

  it('setQuarterBPM', () => {
    const mm = new MetronomeMark({ number: 60, beatUnit: 'half' })
    mm.setQuarterBPM(240)
    expect(mm.number).toBe(120) // 240 quarter → 120 half
  })

  it('numberSounding', () => {
    const mm = new MetronomeMark({ numberSounding: 168 })
    expect(mm.number).toBeUndefined()
    expect(mm.numberSounding).toBe(168)
  })

  it('parentheses', () => {
    const mm = new MetronomeMark({ number: 120, parentheses: true })
    expect(mm.parentheses).toBe(true)
  })

  it('toString', () => {
    const mm = new MetronomeMark({ number: 120 })
    expect(mm.toString()).toContain('120')
  })
})
