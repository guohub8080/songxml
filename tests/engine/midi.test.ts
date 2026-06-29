import { describe, it, expect } from 'vitest'
import { parseMidi } from 'midi-file'
import {
  Score, Part, Note, Rest, Chord,
  TrebleClef, TimeSignature, MetronomeMark,
} from '../../src/engine/index'

describe('Pitch.midi', () => {
  it('C4 → 60', () => {
    expect(new Note('C4').pitch.midi).toBe(60)
  })
  it('A4 → 69', () => {
    expect(new Note('A4').pitch.midi).toBe(69)
  })
  it('C5 → 72', () => {
    expect(new Note('C5').pitch.midi).toBe(72)
  })
  it('C#4 → 61', () => {
    expect(new Note('C#4').pitch.midi).toBe(61)
  })
  it('Bb3 → 58 (B-3)', () => {
    expect(new Note('B-3').pitch.midi).toBe(58)
  })
})

describe('Score.toMidi()', () => {
  it('产出合法 MIDI 二进制（Uint8Array）', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TrebleClef())
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Note('D4', { duration: 1 }))
    p.append(new Note('E4', { duration: 1 }))
    p.append(new Note('F4', { duration: 1 }))
    s.append(p)
    const bytes = s.toMidi()
    expect(bytes).toBeInstanceOf(Uint8Array)
    expect(bytes.length).toBeGreaterThan(0)
    // MThd 头
    expect(bytes[0]).toBe(0x4d) // 'M'
    expect(bytes[1]).toBe(0x54) // 'T'
    expect(bytes[2]).toBe(0x68) // 'h'
    expect(bytes[3]).toBe(0x64) // 'd'
  })

  it('MIDI header: format=1, 2 tracks (conductor + part), PPQ=10080', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    expect(parsed.header.format).toBe(1)
    expect(parsed.header.numTracks).toBe(2)  // conductor + 1 part
    expect(parsed.header.ticksPerBeat).toBe(10080)
  })

  it('conductor track 含 setTempo（默认 120 BPM）', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    const conductor = parsed.tracks[0]
    const tempo = conductor.find(e => e.type === 'setTempo')
    expect(tempo).toBeDefined()
    // 120 BPM → 500000 microseconds per beat
    expect((tempo as { microsecondsPerBeat: number }).microsecondsPerBeat).toBe(500000)
  })

  it('MetronomeMark 影响 tempo', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new MetronomeMark({ number: 90 }))
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    const tempo = parsed.tracks[0].find(e => e.type === 'setTempo') as { microsecondsPerBeat: number }
    // 90 BPM → 60000000/90 = 666667
    expect(tempo.microsecondsPerBeat).toBe(666667)
  })

  it('part track 含 NOTE_ON + NOTE_OFF', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Note('D4', { duration: 1 }))
    s.append(p)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    const partTrack = parsed.tracks[1]
    const noteOns = partTrack.filter(e => e.type === 'noteOn')
    const noteOffs = partTrack.filter(e => e.type === 'noteOff')
    expect(noteOns.length).toBe(2)
    expect(noteOffs.length).toBe(2)
    // C4 = 60, D4 = 62
    expect((noteOns[0] as { noteNumber: number }).noteNumber).toBe(60)
    expect((noteOns[1] as { noteNumber: number }).noteNumber).toBe(62)
  })

  it('和弦：3 个音同时 NOTE_ON', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Chord(['C4', 'E4', 'G4'], { duration: 1 }))
    s.append(p)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    const partTrack = parsed.tracks[1]
    const noteOns = partTrack.filter(e => e.type === 'noteOn')
    expect(noteOns.length).toBe(3)  // C+E+G
  })

  it('Rest 不产生 MIDI 事件', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Rest({ duration: 1 }))
    p.append(new Note('E4', { duration: 1 }))
    s.append(p)
    const bytes = s.toMidi()
    const parsed = parseMidi(Array.from(bytes))
    const partTrack = parsed.tracks[1]
    const noteOns = partTrack.filter(e => e.type === 'noteOn')
    expect(noteOns.length).toBe(2)  // 只有 2 个 Note，Rest 无事件
  })
})
