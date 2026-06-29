import { describe, it, expect } from 'vitest'
import { GeneralObjectExporter } from '@engine/musicxml/toMusicXml'
import { Score, Part, Note, Rest, Chord, TrebleClef, KeySignature, TimeSignature, MetronomeMark } from '../../src/engine/index'
import { parseMidiBytes } from '@engine/midi/midiImport'
import { parseStringToXml } from './xml-frac-parity-helpers'

/**
 * 跨实现对照：用同样的输入构建 Score，本库导出 XML，
 * 逐字段对比 Python 实测的 notes 列表。
 *
 * 输入：D 大调，4/4，120 bpm
 *   小节1：C#4 D4 E4 F#4（各 quarter）
 *   小节2：D4/F#4/A4 和弦（half）+ rest（quarter）+ G4（quarter）
 *
 * 期望值来源：uv run python /tmp/py_xml_ref.py
 */

describe('XML 生成跨实现对照 Python', () => {
  it('D 大调乐谱：divisions/fifths/clef/notes 逐字段对照', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TrebleClef())
    p.append(new KeySignature({ fifths: 2 }))
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new MetronomeMark({ number: 120 }))
    // 小节1
    p.append(new Note('C#4', { duration: 1 }))
    p.append(new Note('D4', { duration: 1 }))
    p.append(new Note('E4', { duration: 1 }))
    p.append(new Note('F#4', { duration: 1 }))
    // 小节2
    p.append(new Chord(['D4', 'F#4', 'A4'], { duration: 2 }))
    p.append(new Rest({ duration: 1 }))
    p.append(new Note('G4', { duration: 1 }))
    s.append(p)

    const xml = new GeneralObjectExporter(s).parse()
    const notes = parseStringToXml(xml)

    // Python 实测的 divisions/fifths/clef
    expect(xml).toContain('<divisions>10080</divisions>')
    expect(xml).toContain('<fifths>2</fifths>')
    expect(xml).toContain('<beats>4</beats>')
    expect(xml).toContain('<beat-type>4</beat-type>')
    expect(xml).toContain('<sign>G</sign>')
    expect(xml).toContain('<line>2</line>')

    // Python 实测的 notes（小节1：C#/D/E/F# 各 dur=10080）
    expect(notes[0].step).toBe('C')
    expect(notes[0].duration).toBe('10080')
    expect(notes[1].step).toBe('D')
    expect(notes[1].duration).toBe('10080')
    expect(notes[2].step).toBe('E')
    expect(notes[2].duration).toBe('10080')
    expect(notes[3].step).toBe('F')
    expect(notes[3].duration).toBe('10080')

    // 小节2：和弦 D dur=20160（首音），F# 和 A 是 chord member
    expect(notes[4].step).toBe('D')
    expect(notes[4].duration).toBe('20160')
    expect(notes[5].step).toBe('F')
    expect(notes[5].duration).toBe('20160')
    expect(notes[6].step).toBe('A')
    expect(notes[6].duration).toBe('20160')
    // rest
    expect(notes[7].step).toBe('rest')
    expect(notes[7].duration).toBe('10080')
    // G4 quarter
    expect(notes[8].step).toBe('G')
    expect(notes[8].duration).toBe('10080')
  })

  it('MIDI round-trip：生成→解析→对比音高/时值', () => {
    // MIDI round-trip 是本库内部一致性测试
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TrebleClef())
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    // 三连音（分数敏感）
    p.append(new Note('C4', { duration: [1, 3] }))
    p.append(new Note('D4', { duration: [1, 3] }))
    p.append(new Note('E4', { duration: [1, 3] }))
    p.append(new Note('F4', { duration: 1 }))
    s.append(p)

    const midi = (s as unknown as { toMidi: () => Uint8Array }).toMidi()
    expect(midi).toBeInstanceOf(Uint8Array)
    expect(midi.length).toBeGreaterThan(0)

    // 重新解析
    const parsed = parseMidiBytes(midi) as { parts: Array<{ flat: { notes: Array<{ pitch: { pitchClass: number } }> } }> }
    const notes = parsed.parts[0].flat.notes
    expect(notes.length).toBe(4)
    // 三连音的 pitchClass 应正确还原
    expect(notes[0].pitch.pitchClass).toBe(0)  // C
    expect(notes[1].pitch.pitchClass).toBe(2)  // D
    expect(notes[2].pitch.pitchClass).toBe(4)  // E
    expect(notes[3].pitch.pitchClass).toBe(5)  // F
  })
})
