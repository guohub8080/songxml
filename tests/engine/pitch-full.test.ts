import { describe, it, expect } from 'vitest'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import { Pitch } from '@engine/pitch/Pitch'

describe('Pitch 基本属性补全', () => {
  it('name: D# → D#', () => {
    const p = new Pitch('D#5')
    expect(p.name).toBe('D#')
  })
  it('name: Bb (B-)', () => {
    const p = new Pitch('Bb')
    expect(p.name).toBe('B-')
  })
  it('nameWithOctave: G#4', () => {
    const p = new Pitch('G#4')
    expect(p.nameWithOctave).toBe('G#4')
  })
  it('nameWithOctave 无 octave', () => {
    const p = new Pitch('C#')
    expect(p.nameWithOctave).toBe('C#')
  })
  it('implicitOctave 缺失时=4', () => {
    const p = new Pitch('D#')
    expect(p.implicitOctave).toBe(4)
  })
  it('implicitOctave 已设置', () => {
    const p = new Pitch('D#5')
    expect(p.implicitOctave).toBe(5)
  })
  it('unicodeName: G# → G♯', () => {
    const p = new Pitch('G#')
    expect(p.unicodeName).toBe('G♯')
  })
  it('unicodeName: Bb → B♭', () => {
    const p = new Pitch('Bb')
    expect(p.unicodeName).toBe('B♭')
  })
  it('unicodeNameWithOctave', () => {
    const p = new Pitch('C#4')
    expect(p.unicodeNameWithOctave).toBe('C♯4')
  })
})

describe('Pitch ps / pitchClass', () => {
  it('ps: C4 = 60', () => {
    expect(new Pitch('C4').ps).toBe(60)
  })
  it('ps: D#4 = 63', () => {
    expect(new Pitch('D#4').ps).toBe(63)
  })
  it('ps: Bb3 = 58', () => {
    expect(new Pitch('B-3').ps).toBe(58)
  })
  it('ps: 无 octave 默认 4', () => {
    expect(new Pitch('C').ps).toBe(60)
  })
  it('pitchClass: A3 = 9', () => {
    expect(new Pitch('A3').pitchClass).toBe(9)
  })
  it('pitchClass: D#3 = 3', () => {
    expect(new Pitch('D#3').pitchClass).toBe(3)
  })
  it('pitchClass: C4 = 0', () => {
    expect(new Pitch('C4').pitchClass).toBe(0)
  })
  it('pitchClass: B4 = 11', () => {
    expect(new Pitch('B4').pitchClass).toBe(11)
  })
})

describe('Pitch midi', () => {
  it('C4 = 60', () => { expect(new Pitch('C4').midi).toBe(60) })
  it('A4 = 69', () => { expect(new Pitch('A4').midi).toBe(69) })
  it('C#4 = 61', () => { expect(new Pitch('C#4').midi).toBe(61) })
  it('Bb3 = 58', () => { expect(new Pitch('B-3').midi).toBe(58) })
  it('C5 = 72', () => { expect(new Pitch('C5').midi).toBe(72) })
})

describe('Pitch 比较运算', () => {
  it('C4 < D4', () => {
    expect(new Pitch('C4').lessThan(new Pitch('D4'))).toBe(true)
  })
  it('D4 > C4', () => {
    expect(new Pitch('D4').greaterThan(new Pitch('C4'))).toBe(true)
  })
  it('C4 == C4', () => {
    expect(new Pitch('C4').equals(new Pitch('C4'))).toBe(true)
  })
  it('C4 != D4', () => {
    expect(new Pitch('C4').equals(new Pitch('D4'))).toBe(false)
  })
})

describe('Pitch fullName', () => {
  it('A-3', () => {
    expect(new Pitch('A-3').fullName).toContain('A-flat')
    expect(new Pitch('A-3').fullName).toContain('octave 3')
  })
  it('C4', () => {
    expect(new Pitch('C4').fullName).toContain('C')
  })
})

describe('Pitch toString', () => {
  it('C#4 → C#4', () => {
    expect(new Pitch('C#4').toString()).toBe('C#4')
  })
})

describe('Pitch step setter', () => {
  it('设置 step', () => {
    const p = new Pitch('F#5')
    p.step = 'D'
    expect(p.step).toBe('D')
    expect(p.alter).toBe(1) // accidental 不变
  })
  it('非法 step 抛错', () => {
    const p = new Pitch('C4')
    expect(() => { p.step = 'X' }).toThrow()
  })
})

describe('Pitch name setter', () => {
  it('设置 name（含 accidental）', () => {
    const p = new Pitch('C4')
    p.name = 'B-'
    expect(p.step).toBe('B')
    expect(p.alter).toBe(-1)
  })
})

describe('Pitch toElement 不变', () => {
  it('C4', () => {
    expect(renderToXmlFragment(new Pitch('C4').toElement()))
      .toBe('<pitch><step>C</step><octave>4</octave></pitch>')
  })
  it('D#5', () => {
    expect(renderToXmlFragment(new Pitch('D#5').toElement()))
      .toBe('<pitch><step>D</step><alter>1</alter><octave>5</octave></pitch>')
  })
})
