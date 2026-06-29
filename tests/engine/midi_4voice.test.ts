import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { parseMidiBytes } from '@engine/midi/midiImport'

/**
 * MIDI 4 声部 round-trip 对照。
 *
 * Python print 确认 11 个 notes：
 *   C5(4.0) E4(2.0) G4(2.0) C4(1.0) D4(1.0) E4(1.0) F4(1.0) G3×4(1.0)
 */
const FIXTURE = join(__dirname, '..', 'fixtures', 'py_generated', 'midi_4voice.mid')

describe('MIDI 4 声部 round-trip 对照 Python', () => {
  it('11 个音符的音高和数量对齐', () => {
    const midiData = readFileSync(FIXTURE) as unknown as Uint8Array
    const parsed = parseMidiBytes(midiData)
    const notes = parsed.parts[0].flat.notes

    // Python: 11 notes
    expect(notes.length).toBe(11)

    // 音高序列对照（Python: C5 E4 G4 C4 D4 E4 F4 G3 G3 G3 G3）
    const expectedPCs = [0, 4, 7, 0, 2, 4, 5, 7, 7, 7, 7]
    for (let i = 0; i < expectedPCs.length; i++) {
      expect(notes[i].pitch.pitchClass).toBe(expectedPCs[i])
    }
  })
})
