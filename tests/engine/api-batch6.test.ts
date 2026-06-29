import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Voice } from '@engine/stream/Voice'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Measure } from '@engine/stream/measure'
import { Repeat } from '@engine/bar/Repeat'
import { Score, Part } from '@engine/stream/Score'
import { parseMidiBytes } from '@engine/midi/midiImport'
import { Pitch } from '@engine/pitch/Pitch'
import { Duration } from '@engine/duration/Duration'

describe('mergeElements', () => {
  it('合并两个 Stream 的元素', () => {
    const s1 = new Stream()
    s1.append(new Note('C4', { duration: 1 }))
    const s2 = new Stream()
    s2.append(new Note('D4', { duration: 1 }))
    s1.mergeElements(s2)
    expect(s1.notes.length).toBe(2)
  })
})

describe('expandRepeats', () => {
  it('2 小节反复 → 4 小节', () => {
    const p = new Part({ id: 'P1' })
    const m1 = new Measure()
    m1.number = 1
    m1.insert(0, new Repeat('start') as never)
    m1.insert(0, new Note('C4', { duration: 4 }) as never)
    const m2 = new Measure()
    m2.number = 2
    m2.insert(0, new Repeat('end') as never)
    m2.insert(0, new Note('D4', { duration: 4 }) as never)
    p.append(m1)
    p.append(m2)
    const expanded = p.expandRepeats()
    const measures = expanded.getElementsByClass('Measure' as never)
    expect(measures.length).toBe(4)
  })
})

describe('MIDI 导入：多 Part round-trip', () => {
  it('多 Part Score MIDI round-trip', () => {
    const s = new Score({ title: 'multi' })
    const p1 = new Part({ id: 'P1' })
    p1.append(new Note('C4', { duration: 1 }))
    p1.append(new Note('E4', { duration: 1 }))
    const p2 = new Part({ id: 'P2' })
    p2.append(new Note('G4', { duration: 2 }))
    s.append(p1)
    s.append(p2)
    const midi = s.toMidi()
    const parsed = parseMidiBytes(midi)
    expect(parsed.parts.length).toBe(2)
    expect(parsed.parts[0].flat.notes.map(n => n.pitch.nameWithOctave)).toEqual(['C4', 'E4'])
    expect(parsed.parts[1].flat.notes.map(n => n.pitch.nameWithOctave)).toEqual(['G4'])
  })
  it('含休止符 MIDI round-trip offset', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Rest({ duration: 1 }))
    p.append(new Note('E4', { duration: 2 }))
    s.append(p)
    const parsed = parseMidiBytes(s.toMidi())
    const notes = parsed.parts[0].flat.notes
    expect(notes[1].offset).toBe(2)
  })
})

describe('Pitch.transpose', () => {
  it('C4 +4 semitones = E4', () => {
    const p = new Pitch('C4')
    p.transpose(4, true)
    expect(p.nameWithOctave).toBe('E4')
  })
  it('G4 -3 semitones = E4', () => {
    const p = new Pitch('G4')
    p.transpose(-3, true)
    expect(p.nameWithOctave).toBe('E4')
  })
  it('Pitch from midi 60 = C (octave may differ)', () => {
    const p = new Pitch({ midi: 60 } as never)
    expect(p.step).toBe('C')
    expect(p.midi).toBe(60)
  })
})

describe('Duration 属性', () => {
  it('Duration(1.25): type=complex, components=2', () => {
    const d = new Duration(1.25)
    expect(d.type).toBe('complex')
    expect(d.components.length).toBe(2)
  })
  it('Duration(1.5): type=quarter, dots=1', () => {
    const d = new Duration(1.5)
    expect(d.type).toBe('quarter')
    expect(d.dots).toBe(1)
  })
  it('Duration(1).divisions = 10080', () => {
    const d = new Duration(1)
    expect(d.divisions).toBe(10080)
  })
})
