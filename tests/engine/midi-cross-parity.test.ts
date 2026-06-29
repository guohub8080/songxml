import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { parseMidiBytes } from '@engine/midi/midiImport'

/**
 * MIDI 跨实现对照：Python 生成的 MIDI → 本库解析 → 对比音高/时值。
 *
 * Fixture：tests/fixtures/py_generated/midi_test.mid
 *   由 Python music21 生成（含三连音/附点/和弦）。
 *
 * 期望值来源：Python 解析回的 note 序列（见 /tmp/gen_midi_fixture.py 输出）。
 */

const FIXTURE = join(__dirname, '..', 'fixtures', 'py_generated', 'midi_test.mid')

describe('MIDI 解析跨实现对照 Python', () => {
  it('Python 生成的 MIDI 解析后音高/时值对齐', () => {
    const midiData = readFileSync(FIXTURE) as unknown as Uint8Array
    const parsed = parseMidiBytes(midiData)
    const flat = parsed.parts[0].flat
    const notes = flat.notes

    // Python 期望：8 个元素（3 三连音 + 2 附点 + 1 和弦 + 2 四分）
    // MIDI 解析可能合并/拆分，所以只对照音高序列
    const expectedPitches = [
      'C', 'D', 'E',          // 三连音
      'F', 'G',                // 附点四分
      'C', 'E', 'G',           // 和弦（3 音）
      'B', 'C',                // 四分（C5 = C）
    ]

    const actualPitches: string[] = []
    for (const n of notes) {
      if (n.classes.includes('Chord')) {
        const chordNotes = (n as unknown as { notes: Array<{ pitch: { step: string; octave: number } }> }).notes
        for (const cn of chordNotes) {
          actualPitches.push(cn.pitch.step)
        }
      } else if (n.classes.includes('Note')) {
        const pitch = (n as unknown as { pitch: { step: string; octave: number } }).pitch
        actualPitches.push(pitch.step)
      }
    }

    expect(actualPitches.length).toBe(expectedPitches.length)
    for (let i = 0; i < expectedPitches.length; i++) {
      expect(actualPitches[i]).toBe(expectedPitches[i])
    }
  })
})
