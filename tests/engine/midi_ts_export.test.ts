import { describe, it, expect } from 'vitest'
import { Score, Part, Note, TrebleClef, TimeSignature } from '../../src/engine/index'
import { parseMidiBytes } from '@engine/midi/midiImport'

/**
 * MIDI 双向对照：TS 生成 MIDI → Python 解析确认音高/时值。
 *
 * Python print 插桩确认期望值（midi_ts_export_ref.mid 解析回）：
 *   C4=1.0  D4=0.5  E4=0.5  F4=1/3  G4=1/3  A4=1/3  B4→拆成 1.0+0.5
 */
describe('MIDI TS 导出对照 Python 解析', () => {
  it('TS 生成的 MIDI 音高序列与 Python 一致', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TrebleClef())
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Note('D4', { duration: 0.5 }))
    p.append(new Note('E4', { duration: 0.5 }))
    p.append(new Note('F4', { duration: [1, 3] }))
    p.append(new Note('G4', { duration: [1, 3] }))
    p.append(new Note('A4', { duration: [1, 3] }))
    p.append(new Note('B4', { duration: 1.5 }))
    s.append(p)

    const midi = (s as unknown as { toMidi: () => Uint8Array }).toMidi()
    expect(midi).toBeInstanceOf(Uint8Array)
    expect(midi.length).toBeGreaterThan(0)

    // 解析回来
    const parsed = parseMidiBytes(midi) as { parts: Array<{ flat: { notes: Array<{ pitch: { pitchClass: number; nameWithOctave: string } }> } }> }
    const notes = parsed.parts[0].flat.notes

    // 音高序列对照
    const expectedPCs = [0, 2, 4, 5, 7, 9, 11]  // C D E F G A B
    expect(notes.length).toBeGreaterThanOrEqual(expectedPCs.length)
    for (let i = 0; i < expectedPCs.length; i++) {
      expect(notes[i].pitch.pitchClass).toBe(expectedPCs[i])
    }
  })
})
