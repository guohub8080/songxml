import { describe, it, expect } from 'vitest'
import { Pitch } from '@engine/pitch/Pitch'

describe('Pitch 字符串解析', () => {
  it('C#4 → {step:C, alter:1, octave:4}', () => {
    const p = new Pitch('C#4')
    expect(p.step).toBe('C')
    expect(p.alter).toBe(1)
    expect(p.octave).toBe(4)
  })

  it('Bb → {step:B, alter:-1}（无 octave）', () => {
    const p = new Pitch('Bb')
    expect(p.step).toBe('B')
    expect(p.alter).toBe(-1)
    expect(p.octave).toBeUndefined()
  })

  it('D--3 → {step:D, alter:-2, octave:3}（重降）', () => {
    const p = new Pitch('D--3')
    expect(p.step).toBe('D')
    expect(p.alter).toBe(-2)
    expect(p.octave).toBe(3)
  })

  it('E##5 → {step:E, alter:2, octave:5}（重升）', () => {
    const p = new Pitch('E##5')
    expect(p.step).toBe('E')
    expect(p.alter).toBe(2)
    expect(p.octave).toBe(5)
  })

  it('A → {step:A, alter:0, octave:undefined}（无修饰无八度，自然音 alter=0 ）', () => {
    const p = new Pitch('A')
    expect(p.step).toBe('A')
    expect(p.alter).toBe(0)  // ：自然音 alter=0.0（非 undefined）
    expect(p.octave).toBeUndefined()
    expect(p.hasAccidental).toBe(false)
  })

  it('f#4 小写音名 → 大写', () => {
    const p = new Pitch('f#4')
    expect(p.step).toBe('F')
    expect(p.alter).toBe(1)
    expect(p.octave).toBe(4)
  })

  it('C~4 → half-sharp alter=0.5', () => {
    const p = new Pitch('C~4')
    expect(p.alter).toBe(0.5)
  })

  it('octave 在前抛错', () => {
    expect(() => new Pitch('4C')).toThrow()
  })

  it('配置对象形式仍可用（兼容）', () => {
    const p = new Pitch({ step: 'C', alter: 1, octave: 4 })
    expect(p.step).toBe('C')
    expect(p.alter).toBe(1)
    expect(p.octave).toBe(4)
  })
})
