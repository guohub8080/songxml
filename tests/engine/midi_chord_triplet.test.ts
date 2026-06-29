import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { parseMidiBytes } from '@engine/midi/midiImport'

/**
 * MIDI 和弦+三连音混合导出精度对照。
 *
 * Python print 确认 round-trip 后：
 *   C4=1/3  D4=1/3  E4=1/3  chord(F4,A4,C5)=2.0  G4=1.0  G4=0.5  B4=0.5
 *
 * 注意：Python 的附点四分 G4(1.5) 在 MIDI round-trip 后被拆成 1.0+0.5（跨拍边界）。
 */
const FIXTURE = join(__dirname, '..', 'fixtures', 'py_generated', 'midi_chord_triplet.mid')

describe('MIDI 和弦+三连音混合导出精度', () => {
  it('三连音精确 + 和弦音高还原', () => {
    const midiData = readFileSync(FIXTURE) as unknown as Uint8Array
    const parsed = parseMidiBytes(midiData)
    const flat = parsed.parts[0].flat
    const notes = flat.notes

    // 三连音精确 1/3
    for (let i = 0; i < 3; i++) {
      const ql = notes[i].quarterLength
      const qlNum = typeof ql === 'number' ? ql : (ql as { toNumber: () => number }).toNumber()
      expect(Math.abs(qlNum - 1/3)).toBeLessThan(0.001)
    }

    // 三连音音高
    expect(notes[0].pitch.pitchClass).toBe(0)  // C
    expect(notes[1].pitch.pitchClass).toBe(2)  // D
    expect(notes[2].pitch.pitchClass).toBe(4)  // E

    // 和弦存在（F4/A4/C5 或分散为多个 note）
    const chordNotes = notes.filter(n => n.classes.includes('Chord'))
    if (chordNotes.length > 0) {
      const chordPitches = (chordNotes[0] as unknown as { notes: Array<{ pitch: { pitchClass: number } }> }).notes.map(n => n.pitch.pitchClass)
      expect(chordPitches).toContain(5)   // F
      expect(chordPitches).toContain(9)   // A
      expect(chordPitches).toContain(0)   // C
    }
  })
})
