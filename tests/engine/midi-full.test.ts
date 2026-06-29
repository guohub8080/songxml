import { describe, it, expect } from 'vitest'
import { parseMidi } from 'midi-file'
import {
  Score, Part, Note, Rest, Chord,
  TrebleClef, TimeSignature, MetronomeMark,
} from '../../src/engine/index'
import { Piano, Violin } from '@engine/instrument'
import { scoreToMidiBytes, PPQ } from '@engine/midi/midiExport'

describe('MIDI 导出补全', () => {
  it('programChange: Piano → program=0', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    const inst = new Piano()
    p.append(inst)
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    const partTrack = parsed.tracks[1]
    const pc = partTrack.find(e => e.type === 'programChange') as { programNumber: number }
    expect(pc).toBeDefined()
    expect(pc.programNumber).toBe(0)
  })

  it('programChange: Violin → program=40', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Violin())
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    const pc = parsed.tracks[1].find(e => e.type === 'programChange') as { programNumber: number }
    expect(pc.programNumber).toBe(40)
  })

  it('多 Part channel 分配', () => {
    const s = new Score()
    const p1 = new Part({ id: 'P1' })
    p1.append(new Note('C4', { duration: 1 }))
    const p2 = new Part({ id: 'P2' })
    p2.append(new Note('E4', { duration: 1 }))
    s.append(p1)
    s.append(p2)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    // track 1 (part 1) channel
    const noteOn1 = parsed.tracks[1].find(e => e.type === 'noteOn') as { channel: number }
    // track 2 (part 2) channel
    const noteOn2 = parsed.tracks[2].find(e => e.type === 'noteOn') as { channel: number }
    expect(noteOn1.channel).not.toBe(noteOn2.channel)
  })

  it('velocity: note.volume.velocity=64 → velocity=64', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    const n = new Note('C4', { duration: 1 })
    n.volume.velocity = 64
    p.append(n)
    s.append(p)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    const noteOn = parsed.tracks[1].find(e => e.type === 'noteOn') as { velocity: number }
    expect(noteOn.velocity).toBe(64)
  })

  it('velocity: 默认 90', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    const noteOn = parsed.tracks[1].find(e => e.type === 'noteOn') as { velocity: number }
    expect(noteOn.velocity).toBe(90)
  })

  it('track name', () => {
    const s = new Score()
    const p = new Part({ id: 'P1', name: 'Flute' })
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    const tn = parsed.tracks[1].find(e => e.type === 'trackName') as { text: string }
    expect(tn.text).toBe('Flute')
  })

  it('tempo: MetronomeMark number=90', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new MetronomeMark({ number: 90 }))
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    const tempo = parsed.tracks[0].find(e => e.type === 'setTempo') as { microsecondsPerBeat: number }
    expect(tempo.microsecondsPerBeat).toBe(666667)
  })

  it('chord: 3 notes 同 channel', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Chord(['C4', 'E4', 'G4'], { duration: 1 }))
    s.append(p)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    const noteOns = parsed.tracks[1].filter(e => e.type === 'noteOn')
    expect(noteOns.length).toBe(3)
    const channels = new Set(noteOns.map(e => (e as { channel: number }).channel))
    expect(channels.size).toBe(1)
  })
})
