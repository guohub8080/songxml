import { describe, it, expect } from 'vitest'
import { scoreToMidiBytes, PPQ } from '@engine/midi/midiExport'
import { parseMidiBytes, midiToPitchName } from '@engine/midi/midiImport'
import { Score, Part, Note, Chord, MetronomeMark } from '@engine/index'
import { Piano } from '@engine/instrument'

describe('MIDI 导入: 基本往返', () => {
  it('单个 Note 导出再导入', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Piano())
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)

    const bytes = scoreToMidiBytes(s)
    const s2 = parseMidiBytes(bytes)

    expect(s2.parts.length).toBe(1)
    const notes = s2.parts[0].getElementsByClass(Note)
    expect(notes.length).toBe(1)
    expect(notes[0].pitch.midi).toBe(60) // C4 = 60
    expect(notes[0].quarterLength).toBeCloseTo(1, 5)
  })

  it('多个 Note 顺序排列', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Note('D4', { duration: 1 }))
    p.append(new Note('E4', { duration: 1 }))
    s.append(p)

    const bytes = scoreToMidiBytes(s)
    const s2 = parseMidiBytes(bytes)

    const notes = s2.parts[0].getElementsByClass(Note)
    expect(notes.length).toBe(3)
    expect(notes[0].pitch.midi).toBe(60) // C4
    expect(notes[1].pitch.midi).toBe(62) // D4
    expect(notes[2].pitch.midi).toBe(64) // E4
    // offset 递进
    expect(notes[0].offset).toBeCloseTo(0, 5)
    expect(notes[1].offset).toBeCloseTo(1, 5)
    expect(notes[2].offset).toBeCloseTo(2, 5)
  })

  it('力度（velocity）往返', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    const n = new Note('C4', { duration: 1 })
    n.volume.velocity = 80
    p.append(n)
    s.append(p)

    const bytes = scoreToMidiBytes(s)
    const s2 = parseMidiBytes(bytes)
    const notes = s2.parts[0].getElementsByClass(Note)
    expect(notes[0].volume.velocity).toBe(80)
  })

  it('tempo（MetronomeMark）往返', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new MetronomeMark({ number: 90 }))
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)

    const bytes = scoreToMidiBytes(s)
    const s2 = parseMidiBytes(bytes)
    const part = s2.parts[0]
    const metronomes = part.getElementsByClass(MetronomeMark)
    expect(metronomes.length).toBe(1)
    expect(metronomes[0].number).toBe(90)
  })

  it('不同时值的音符', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 0.5 }))  // eighth
    p.append(new Note('D4', { duration: 1.5 }))  // dotted quarter
    p.append(new Note('E4', { duration: 2 }))    // half
    s.append(p)

    const bytes = scoreToMidiBytes(s)
    const s2 = parseMidiBytes(bytes)
    const notes = s2.parts[0].getElementsByClass(Note)
    expect(notes.length).toBe(3)
    expect(notes[0].quarterLength).toBeCloseTo(0.5, 5)
    expect(notes[1].quarterLength).toBeCloseTo(1.5, 5)
    expect(notes[2].quarterLength).toBeCloseTo(2, 5)
  })
})

describe('MIDI 导入: 多 track', () => {
  it('两个 Part 各成 track', () => {
    const s = new Score()
    const p1 = new Part({ id: 'P1' })
    p1.append(new Note('C4', { duration: 1 }))
    const p2 = new Part({ id: 'P2' })
    p2.append(new Note('G4', { duration: 1 }))
    s.append(p1)
    s.append(p2)

    const bytes = scoreToMidiBytes(s)
    const s2 = parseMidiBytes(bytes)
    expect(s2.parts.length).toBe(2)
  })
})

describe('midiToPitchName', () => {
  it('middle C = 60 → C4', () => {
    expect(midiToPitchName(60)).toBe('C4')
  })
  it('A4 = 69 → A4', () => {
    expect(midiToPitchName(69)).toBe('A4')
  })
  it('C5 = 72 → C5', () => {
    expect(midiToPitchName(72)).toBe('C5')
  })
  it('C3 = 48 → C3', () => {
    expect(midiToPitchName(48)).toBe('C3')
  })
  it('C#4 = 61 → C#4', () => {
    expect(midiToPitchName(61)).toBe('C#4')
  })
})
