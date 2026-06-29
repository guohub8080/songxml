import { describe, it, expect } from 'vitest'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { Chord } from '@engine/chord/Chord'
import { Rest } from '@engine/note/Rest'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { parseMidiBytes } from '@engine/midi/midiImport'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'

/**
 * MIDI 导入扩展测试：多 track、和弦、速度变化、长音程。
 */

describe('MIDI 导入：多 track 复杂场景', () => {
  it('3 Part 各有不同音符', () => {
    const s = new Score()
    const p1 = new Part({ id: 'P1' })
    p1.append(new Note('C4', { duration: 2 }))
    const p2 = new Part({ id: 'P2' })
    p2.append(new Note('E4', { duration: 2 }))
    const p3 = new Part({ id: 'P3' })
    p3.append(new Note('G4', { duration: 2 }))
    s.append(p1); s.append(p2); s.append(p3)
    const parsed = parseMidiBytes(s.toMidi())
    expect(parsed.parts.length).toBe(3)
    expect(parsed.parts[0].flat.notes[0].pitch.nameWithOctave).toBe('C4')
    expect(parsed.parts[1].flat.notes[0].pitch.nameWithOctave).toBe('E4')
    expect(parsed.parts[2].flat.notes[0].pitch.nameWithOctave).toBe('G4')
  })

  it('和弦导出→导入→和弦还原', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Chord(['C4', 'E4', 'G4'], { duration: 2 }))
    p.append(new Note('C5', { duration: 2 }))
    s.append(p)
    const parsed = parseMidiBytes(s.toMidi())
    const nr = parsed.parts[0].flat.notesAndRests
    // C4+E4+G4 should come back as simultaneous notes or chord
    const allPitches = nr.flatMap(e =>
      e.classes.includes('Chord')
        ? (e as unknown as { pitches: { nameWithOctave: string }[] }).pitches.map(pp => pp.nameWithOctave)
        : [(e as unknown as { pitch: { nameWithOctave: string } }).pitch.nameWithOctave]
    ).sort()
    expect(allPitches).toEqual(['C4', 'C5', 'E4', 'G4'])
  })

  it('速度变化（不同 BPM）', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new MetronomeMark({ number: 90 }))
    p.append(new Note('C4', { duration: 1 }))
    s.append(p)
    const parsed = parseMidiBytes(s.toMidi())
    // tempo should be preserved in MIDI (conductor track or part)
    const allEls = [...parsed.parts[0].flat.elements, ...parsed.parts[0].elements]
    const mms = allEls.filter(e => e && typeof e === 'object' && 'classes' in e && (e as { classes: string[] }).classes.includes('MetronomeMark'))
    expect(mms.length).toBeGreaterThanOrEqual(1)
  })

  it('含休止符的长乐句', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 0.5 }))
    p.append(new Note('D4', { duration: 0.5 }))
    p.append(new Rest({ duration: 1 }))
    p.append(new Note('E4', { duration: 1 }))
    p.append(new Rest({ duration: 0.5 }))
    p.append(new Note('F4', { duration: 1.5 }))
    s.append(p)
    const parsed = parseMidiBytes(s.toMidi())
    const notes = parsed.parts[0].flat.notes
    expect(notes.length).toBe(4)
    expect(notes.map(n => n.pitch.nameWithOctave)).toEqual(['C4', 'D4', 'E4', 'F4'])
    // Check offsets: C=0, D=0.5, E=2, F=3.5
    expect(notes[0].offset).toBe(0)
    expect(notes[1].offset).toBe(0.5)
    expect(notes[2].offset).toBe(2)
    expect(notes[3].offset).toBe(3.5)
  })

  it('极端音域 round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('A0', { duration: 1 }))  // lowest piano note
    p.append(new Note('C8', { duration: 1 }))  // highest piano note
    s.append(p)
    const parsed = parseMidiBytes(s.toMidi())
    const notes = parsed.parts[0].flat.notes
    expect(notes.length).toBe(2)
    expect(notes[0].pitch.midi).toBe(21)  // A0
    expect(notes[1].pitch.midi).toBe(108) // C8
  })

  it('相同音高不同八度', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    for (const n of ['C2', 'C3', 'C4', 'C5', 'C6', 'C7']) {
      p.append(new Note(n, { duration: 0.5 }))
    }
    s.append(p)
    const parsed = parseMidiBytes(s.toMidi())
    const notes = parsed.parts[0].flat.notes
    expect(notes.length).toBe(6)
    expect(notes.map(n => n.pitch.step)).toEqual(['C', 'C', 'C', 'C', 'C', 'C'])
    // Verify ascending octaves
    const octaves = notes.map(n => n.pitch.octave)
    for (let i = 1; i < octaves.length; i++) {
      expect(octaves[i]).toBeGreaterThan(octaves[i - 1])
    }
  })

  it('32 分音符精度（：quantizePost 将 32nd 量化为 16th）', () => {
    // quantizePost 使用默认 divisors (4, 3)
    // 32 分音符 (0.125) 会被量化为 16 分音符 (0.25)
    // 对照 Python 实测：8 个 32nd → 量化后每个 ql=0.25
    const s = new Score()
    const p = new Part({ id: 'P1' })
    for (let i = 0; i < 8; i++) {
      p.append(new Note('C4', { duration: 0.125 }))
    }
    s.append(p)
    const parsed = parseMidiBytes(s.toMidi())
    const notes = parsed.parts[0].flat.notes
    // 量化后每个音符 ql=0.25（参考行为）
    expect(notes.every(n => n.quarterLength === 0.25)).toBe(true)
  })
})
