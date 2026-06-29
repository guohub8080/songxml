import { describe, it, expect } from 'vitest'
import { Instrument, Piano, Violin, Flute, Trumpet, Timpani, Soprano, Guitar, Clarinet, Organ, Harpsichord } from '@engine/instrument'

describe('Instrument 基类', () => {
  it('默认值', () => {
    const i = new Instrument()
    expect(i.instrumentName).toBeUndefined()
    expect(i.midiProgram).toBeUndefined()
    expect(i.classSortOrder).toBe(-25)
  })

  it('构造带 name', () => {
    const i = new Instrument('TestInst')
    expect(i.instrumentName).toBe('TestInst')
  })

  it('bestName', () => {
    const i = new Instrument()
    i.instrumentName = 'Piano'
    expect(i.bestName()).toBe('Piano')
    i.partName = 'MyPart'
    expect(i.bestName()).toBe('MyPart')
  })

  it('toString', () => {
    const i = new Instrument('Piano')
    expect(i.toString()).toBe('Piano')
    i.partName = 'Part1'
    expect(i.toString()).toContain('Part1')
    expect(i.toString()).toContain('Piano')
  })
})

describe('具体乐器', () => {
  it('Piano', () => {
    const p = new Piano()
    expect(p.instrumentName).toBe('Piano')
    expect(p.midiProgram).toBe(0)
    expect(p.instrumentAbbreviation).toBe('Pno')
    expect(p.lowestNote?.name).toBe('A')
    expect(p.highestNote?.name).toBe('C')
  })

  it('Violin', () => {
    const v = new Violin()
    expect(v.instrumentName).toBe('Violin')
    expect(v.midiProgram).toBe(40)
    expect(v.lowestNote?.name).toBe('G')
  })

  it('Flute', () => {
    const f = new Flute()
    expect(f.midiProgram).toBe(73)
    expect(f.lowestNote?.name).toBe('C')
  })

  it('Trumpet', () => {
    const t = new Trumpet()
    expect(t.midiProgram).toBe(56)
  })

  it('Timpani midiProgram=47（midiChannel 默认 None — 定音鼓是有音高打击）', () => {
    const t = new Timpani()
    expect(t.midiChannel).toBeUndefined()
    expect(t.midiProgram).toBe(47)
  })

  it('Soprano', () => {
    const s = new Soprano()
    expect(s.instrumentName).toBe('Soprano')
    expect(s.midiProgram).toBe(52)
  })

  it('Guitar', () => {
    const g = new Guitar()
    expect(g.midiProgram).toBe(24)
    expect(g.lowestNote?.name).toBe('E')
  })

  it('Clarinet', () => {
    const c = new Clarinet()
    expect(c.midiProgram).toBe(71)
  })

  it('Organ（midiProgram=19 Church Organ）', () => {
    const o = new Organ()
    expect(o.midiProgram).toBe(19)
    expect(o.instrumentSound).toBe('keyboard.organ')
  })

  it('Harpsichord', () => {
    const h = new Harpsichord()
    expect(h.midiProgram).toBe(6)
    expect(h.instrumentSound).toBe('keyboard.harpsichord')
  })

  it('继承链', () => {
    const p = new Piano()
    expect(p.classes).toContain('Piano')
    expect(p.classes).toContain('KeyboardInstrument')
    expect(p.classes).toContain('Instrument')
  })
})
