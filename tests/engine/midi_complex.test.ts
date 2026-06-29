import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { parseMidiBytes } from '@engine/midi/midiImport'

/**
 * MIDI 复杂场景双向对照（Python print 插桩确认）。
 *
 * Python 解析 midi_complex.mid 确认：
 *   C4=1/3  D4=1/3  E4=1/3  F4=1.5  G4=0.5  A4=1.0  B4=1/3
 */
const FIXTURE = join(__dirname, '..', 'fixtures', 'py_generated', 'midi_complex.mid')

describe('MIDI 复杂场景对照 Python', () => {
  it('三连音+附点+八分+四分混合的 quarterLength 精确还原', () => {
    const midiData = readFileSync(FIXTURE) as unknown as Uint8Array
    const parsed = parseMidiBytes(midiData)
    const notes = parsed.parts[0].flat.notes

    expect(notes.length).toBe(7)

    // 三连音精确 1/3
    for (let i = 0; i < 3; i++) {
      const ql = notes[i].quarterLength
      const qlNum = typeof ql === 'number' ? ql : (ql as { toNumber: () => number }).toNumber()
      expect(Math.abs(qlNum - 1/3)).toBeLessThan(0.001)
    }

    // 附点四分 1.5
    const ql3 = notes[3].quarterLength
    const ql3Num = typeof ql3 === 'number' ? ql3 : (ql3 as { toNumber: () => number }).toNumber()
    expect(ql3Num).toBe(1.5)

    // 八分 0.5
    const ql4 = notes[4].quarterLength
    const ql4Num = typeof ql4 === 'number' ? ql4 : (ql4 as { toNumber: () => number }).toNumber()
    expect(ql4Num).toBe(0.5)

    // 四分 1.0
    const ql5 = notes[5].quarterLength
    const ql5Num = typeof ql5 === 'number' ? ql5 : (ql5 as { toNumber: () => number }).toNumber()
    expect(ql5Num).toBe(1)

    // 三连音 1/3
    const ql6 = notes[6].quarterLength
    const ql6Num = typeof ql6 === 'number' ? ql6 : (ql6 as { toNumber: () => number }).toNumber()
    expect(Math.abs(ql6Num - 1/3)).toBeLessThan(0.001)
  })
})
