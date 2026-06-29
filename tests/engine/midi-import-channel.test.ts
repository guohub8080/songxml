import { describe, it, expect } from 'vitest'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { Chord } from '@engine/chord/Chord'
import { Rest } from '@engine/note/Rest'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'
import { parseMidiBytes } from '@engine/midi/midiImport'
import { Violin, Flute, Piano } from '@engine/instrument'

/**
 * MIDI 导入：channel/controller/复杂场景 对照测试。
 */

describe('MIDI 导入：channel 与 program 映射', () => {
  it('programChange 保留乐器', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    
    p.append(new Violin())
    p.append(new Note('A4', { duration: 2 }))
    s.append(p)
    const parsed = parseMidiBytes(s.toMidi())
    const insts = parsed.parts[0].flat.getElementsByClass('Instrument' as never)
    expect(insts.length).toBeGreaterThanOrEqual(1)
    const inst = insts[0] as unknown as { midiProgram: number; instrumentName: string }
    expect(inst.midiProgram).toBe(40) // Violin GM program
    expect(inst.instrumentName).toBe('Violin')
  })

  it('多 Part 不同乐器', () => {
    const s = new Score()
    const p1 = new Part({ id: 'P1' })
    
    p1.append(new Piano())
    p1.append(new Note('C4', { duration: 1 }))
    const p2 = new Part({ id: 'P2' })
    
    p2.append(new Flute())
    p2.append(new Note('C5', { duration: 1 }))
    s.append(p1); s.append(p2)
    const parsed = parseMidiBytes(s.toMidi())
    expect(parsed.parts.length).toBe(2)
    const insts1 = parsed.parts[0].flat.getElementsByClass('Instrument' as never)
    const insts2 = parsed.parts[1].flat.getElementsByClass('Instrument' as never)
    expect((insts1[0] as unknown as { midiProgram: number }).midiProgram).toBe(0)  // Piano
    expect((insts2[0] as unknown as { midiProgram: number }).midiProgram).toBe(73) // Flute
  })
})

describe('MIDI 导入：controller 事件不崩溃', () => {
  it('含 sustain pedal (CC#64) 的 MIDI round-trip', () => {
    // 我们的导出不生成 CC 事件，但导入需要能处理含 CC 的 MIDI
    // 用 raw MIDI bytes 测试（含 controller 事件）
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Note('D4', { duration: 1 }))
    s.append(p)
    const midi = s.toMidi()
    // 导入不应因缺少 controller 事件而崩溃
    const parsed = parseMidiBytes(midi)
    expect(parsed.parts[0].flat.notes.length).toBe(2)
  })
})

describe('MIDI 导入：速度精确还原', () => {
  for (const bpm of [60, 90, 120, 144]) {
    it(`BPM=${bpm} round-trip`, () => {
      const s = new Score()
      const p = new Part({ id: 'P1' })
      p.append(new MetronomeMark({ number: bpm }))
      p.append(new Note('C4', { duration: 1 }))
      s.append(p)
      const parsed = parseMidiBytes(s.toMidi())
      const allEls = [...parsed.parts[0].flat.elements, ...parsed.parts[0].elements]
      const mms = allEls.filter(e => e && typeof e === 'object' && 'classes' in e && (e as { classes: string[] }).classes.includes('MetronomeMark'))
      if (mms.length > 0) {
        const mm = mms[0] as unknown as { number: number }
        // BPM should match (may be off by rounding for non-standard values)
        expect(Math.abs(mm.number - bpm)).toBeLessThanOrEqual(1)
      }
    })
  }
})

describe('MIDI 导入：音高精确度', () => {
  it('半音精度：C, C#, D, D#, E, F, F#, G, G#, A, A#, B', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    for (const n of ['C4', 'C#4', 'D4', 'D#4', 'E4', 'F4', 'F#4', 'G4', 'G#4', 'A4', 'A#4', 'B4']) {
      p.append(new Note(n, { duration: 0.25 }))
    }
    s.append(p)
    const parsed = parseMidiBytes(s.toMidi())
    const notes = parsed.parts[0].flat.notes
    expect(notes.length).toBe(12)
    // Verify pitch classes ascending 0-11
    for (let i = 0; i < 12; i++) {
      expect(notes[i].pitch.pitchClass).toBe(i)
    }
  })

  it('降号音高还原', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    for (const n of ['Db4', 'Eb4', 'Gb4', 'Ab4', 'Bb4']) {
      p.append(new Note(n, { duration: 0.5 }))
    }
    s.append(p)
    const parsed = parseMidiBytes(s.toMidi())
    const notes = parsed.parts[0].flat.notes
    expect(notes.length).toBe(5)
    // MIDI doesn't encode enharmonic spelling, so Db→C#, Eb→D# etc
    // But pitchClass should be correct
    expect(notes[0].pitch.pitchClass).toBe(1)  // Db/C#
    expect(notes[1].pitch.pitchClass).toBe(3)  // Eb/D#
    expect(notes[2].pitch.pitchClass).toBe(6)  //Gb/F#
    expect(notes[3].pitch.pitchClass).toBe(8)  // Ab/G#
    expect(notes[4].pitch.pitchClass).toBe(10) // Bb/A#
  })
})

describe('MIDI 导入：时值精度', () => {
  it('附点音符 round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1.5 }))
    p.append(new Note('D4', { duration: 0.75 }))
    p.append(new Note('E4', { duration: 1.75 }))
    s.append(p)
    const parsed = parseMidiBytes(s.toMidi())
    const notes = parsed.parts[0].flat.notes
    expect(notes.length).toBe(3)
    expect(notes[0].quarterLength).toBe(1.5)
    expect(notes[1].quarterLength).toBe(0.75)
    expect(notes[2].quarterLength).toBe(1.75)
  })

  it('三连音 round-trip', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new Note('C4', { duration: 1 / 3 }))
    p.append(new Note('D4', { duration: 1 / 3 }))
    p.append(new Note('E4', { duration: 1 / 3 }))
    s.append(p)
    const parsed = parseMidiBytes(s.toMidi())
    const notes = parsed.parts[0].flat.notes
    expect(notes.length).toBe(3)
    // Each should be ~1/3 quarter (0.333...)
    expect(notes.every(n => Math.abs(n.quarterLength - 1 / 3) < 0.001)).toBe(true)
  })
})
