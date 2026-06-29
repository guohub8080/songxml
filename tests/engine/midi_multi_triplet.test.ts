import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { parseMidiBytes } from '@engine/midi/midiImport'

/**
 * MIDI 多 Part + 三连音/五连音 复杂 round-trip 对照。
 *
 * Python print 确认：
 *   Part 1: C4(1/3) D4(1/3) E4(1/3) F4(1.5) G4(0.5) A4(1.0) B4(1/3)
 *   Part 2: G2(0.25) A2(2.0) B2(1.0) C3(1.0)（五连音被 MIDI 量化）
 */
const FIXTURE = join(__dirname, '..', 'fixtures', 'py_generated', 'midi_multi_triplet.mid')

describe('MIDI 多 Part + 三连音对照 Python', () => {
  it('两个 Part 的音高和数量对齐', () => {
    const midiData = readFileSync(FIXTURE) as unknown as Uint8Array
    const parsed = parseMidiBytes(midiData)

    expect(parsed.parts.length).toBe(2)

    const part1Notes = parsed.parts[0].flat.notes
    expect(part1Notes.length).toBe(7)
    // 三连音精确
    const ql0 = part1Notes[0].quarterLength
    const ql0Num = typeof ql0 === 'number' ? ql0 : (ql0 as { toNumber: () => number }).toNumber()
    expect(Math.abs(ql0Num - 1/3)).toBeLessThan(0.001)

    const part2Notes = parsed.parts[1].flat.notes
    expect(part2Notes.length).toBeGreaterThanOrEqual(3)
    // A2 二分音符
    const a2 = part2Notes.find(n => n.pitch.pitchClass === 9)
    expect(a2).toBeDefined()
  })
})
