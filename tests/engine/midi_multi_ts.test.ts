import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { parseMidiBytes } from '@engine/midi/midiImport'

/**
 * MIDI 多Part+变拍号 round-trip 对照。
 *
 * Python print 确认：
 *   Part 1: C4 D4 E4 F4 G4（5 notes）
 *   Part 2: C2 D2 E2（3 notes）
 */
const FIXTURE = join(__dirname, '..', 'fixtures', 'py_generated', 'midi_multi_ts.mid')

describe('MIDI 多Part+变拍号对照 Python', () => {
  it('两个 Part 的音高序列对齐', () => {
    const midiData = readFileSync(FIXTURE) as unknown as Uint8Array
    const parsed = parseMidiBytes(midiData)

    expect(parsed.parts.length).toBe(2)

    const part1Notes = parsed.parts[0].flat.notes
    expect(part1Notes.length).toBe(5)
    const pcs1 = part1Notes.map(n => n.pitch.pitchClass)
    expect(pcs1).toEqual([0, 2, 4, 5, 7])  // C D E F G

    const part2Notes = parsed.parts[1].flat.notes
    expect(part2Notes.length).toBe(3)
    const pcs2 = part2Notes.map(n => n.pitch.pitchClass)
    expect(pcs2).toEqual([0, 2, 4])  // C D E
  })
})
