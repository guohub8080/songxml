import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { parseMidiBytes } from '@engine/midi/midiImport'

/**
 * MIDI 多 track 跨实现对照：Python 生成的多 track MIDI → 本库解析 → 对比音高/时值。
 *
 * Python 插桩确认：
 *   Part 1: C4(1/3) D4(1/3) E4(1/3) F4(1.0)
 *   Part 2: C2(2.0) G2(2.0)
 */

const FIXTURE = join(__dirname, '..', 'fixtures', 'py_generated', 'midi_multi_track.mid')

describe('MIDI 多 track 跨实现对照 Python', () => {
  it('两个 Part 的音高和数量对齐', () => {
    const midiData = readFileSync(FIXTURE) as unknown as Uint8Array
    const parsed = parseMidiBytes(midiData)

    // Python: 2 parts
    expect(parsed.parts.length).toBe(2)

    // Part 1: 4 notes (三连音 ×3 + 普通四分)
    const part1Notes = parsed.parts[0].flat.notes
    expect(part1Notes.length).toBe(4)
    // 三连音音高
    expect(part1Notes[0].pitch.pitchClass).toBe(0)  // C
    expect(part1Notes[1].pitch.pitchClass).toBe(2)  // D
    expect(part1Notes[2].pitch.pitchClass).toBe(4)  // E
    expect(part1Notes[3].pitch.pitchClass).toBe(5)  // F

    // Part 2: 2 notes (二分音符 ×2)
    const part2Notes = parsed.parts[1].flat.notes
    expect(part2Notes.length).toBe(2)
    expect(part2Notes[0].pitch.pitchClass).toBe(0)  // C
    expect(part2Notes[1].pitch.pitchClass).toBe(7)  // G
  })

  it('三连音 quarterLength 精确还原', () => {
    const midiData = readFileSync(FIXTURE) as unknown as Uint8Array
    const parsed = parseMidiBytes(midiData)
    const part1Notes = parsed.parts[0].flat.notes

    // Python: 三连音 ql=1/3
    const ql0 = part1Notes[0].quarterLength
    // ql 应该是 Fraction(1,3) 或 1/3（opFrac 后）
    const qlNum = typeof ql0 === 'number' ? ql0 : (ql0 as { toNumber: () => number }).toNumber()
    expect(Math.abs(qlNum - 1/3)).toBeLessThan(0.001)

    // 普通四分 ql=1
    const ql3 = part1Notes[3].quarterLength
    const ql3Num = typeof ql3 === 'number' ? ql3 : (ql3 as { toNumber: () => number }).toNumber()
    expect(ql3Num).toBe(1)
  })
})
