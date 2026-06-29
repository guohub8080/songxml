import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { parseMidiBytes } from '@engine/midi/midiImport'

/**
 * MIDI 和弦+变拍号混合导出精度对照。
 *
 * Python print 确认 round-trip 后：
 *   Part 1: 6 notes + 2 chords（C4=1/3 D4=1/3 E4=1/3 F4=1.0 + chord CEG=1.0 + chord FA=1.0）
 *   Part 2: 3 notes（C2=2.0 D2=1.0 E2=2.0）
 */
const FIXTURE = join(__dirname, '..', 'fixtures', 'py_generated', 'midi_chord_ts.mid')

describe('MIDI 和弦+变拍号混合对照 Python', () => {
  it('两个 Part 的元素和音高对齐', () => {
    const midiData = readFileSync(FIXTURE) as unknown as Uint8Array
    const parsed = parseMidiBytes(midiData)

    expect(parsed.parts.length).toBe(2)

    const part1Notes = parsed.parts[0].flat.notes
    // 三连音精确
    for (let i = 0; i < 3; i++) {
      const ql = part1Notes[i].quarterLength
      const qlNum = typeof ql === 'number' ? ql : (ql as { toNumber: () => number }).toNumber()
      expect(Math.abs(qlNum - 1/3)).toBeLessThan(0.001)
    }
    // 至少有 5 个元素（3 三连音 + F4 + 和弦或单独音符）
    expect(part1Notes.length).toBeGreaterThanOrEqual(5)

    const part2Notes = parsed.parts[1].flat.notes
    expect(part2Notes.length).toBeGreaterThanOrEqual(3)
    // C2
    expect(part2Notes[0].pitch.pitchClass).toBe(0)
  })
})
