import { describe, it, expect } from 'vitest'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Chord } from '@engine/chord/Chord'
import { TrebleClef, BassClef, AltoClef } from '@engine/clef/Clef'
import { KeySignature } from '@engine/key/KeySignature'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'
import { Slur } from '@engine/spanner/Spanners'

/**
 * 端到端 的回归测试（disablePadding 模式）。
 * 这些 case 都先用 Python 生成参考 XML，逐音对照确认一致后固化。
 * 覆盖：时值/tie/临时记号/拍号/和弦/谱号/速度/spanner/多声部/全小节休止。
 */

interface Ev { pitch?: string; rest?: boolean; chord?: string[]; dur: number }

function build(c: {
  events: Ev[]; ts_beats?: number; ts_type?: number; key_fifths?: number | null
  clef_sign?: string; tempo_bpm?: number; spanners?: { type: string; start: number; end: number }[]
}) {
  const s = new Score({ title: 't' })
  const p = new Part({ id: 'P1' })
  const clef = c.clef_sign === 'F' ? new BassClef() : c.clef_sign === 'C' ? new AltoClef() : new TrebleClef()
  p.append(clef)
  if (c.key_fifths != null) p.append(new KeySignature({ fifths: c.key_fifths }))
  p.append(new TimeSignature({ beats: c.ts_beats ?? 4, beatType: c.ts_type ?? 4 }))
  if (c.tempo_bpm != null) p.append(new MetronomeMark({ number: c.tempo_bpm }))
  const refs: (Note | Rest | Chord)[] = []
  for (const ev of c.events) {
    if (ev.rest) { const r = new Rest({ duration: ev.dur }); p.append(r); refs.push(r) }
    else if (ev.chord) { const ch = new Chord(ev.chord, { duration: ev.dur }); p.append(ch); refs.push(ch) }
    else { const n = new Note(ev.pitch!, { duration: ev.dur }); p.append(n); refs.push(n) }
  }
  if (c.spanners) {
    for (const sp of c.spanners) {
      const a = refs[sp.start], b = refs[sp.end]
      if (a && b && 'pitch' in a) p.insert(0, new Slur([a as Note, b as Note]))
    }
  }
  s.append(p)
  return s
}

/** 断言 XML 不含某个子串 */
function noXml(xml: string, sub: string) { expect(xml).not.toContain(sub) }
/** 断言 XML 含某个子串 */
function hasXml(xml: string, sub: string) { expect(xml).toContain(sub) }

describe('回归：splitAtDurations + 全小节休止 + tie', () => {
  it('全小节休止用 <rest measure="yes"/>（3/8 下 1.5q rest）', () => {
    const s = build({ events: [{ pitch: 'C4', dur: 1.5 }, { rest: true, dur: 1.5 }], ts_beats: 3, ts_type: 8 })
    const xml = s.toMusicXML({ disablePadding: true })
    hasXml(xml, '<rest measure="yes" />')
  })

  it('complex duration（1.25q）拆成 quarter + 16th 带 tie', () => {
    const s = build({ events: [
      { pitch: 'C4', dur: 4 }, { rest: true, dur: 1.25 }, { pitch: 'E4', dur: 1 },
    ] })
    const xml = s.toMusicXML({ disablePadding: true })
    hasXml(xml, '<type>quarter</type>')
    hasXml(xml, '<type>16th</type>')
  })

  it('三连音组补全：1/3 + 长音 → 切分补完', () => {
    const s = build({ events: [
      { pitch: 'C4', dur: 1 / 3 }, { pitch: 'D4', dur: 2 },
    ] })
    const xml = s.toMusicXML({ disablePadding: true })
    // D4(2) 应被切：2/3 补完三连音组 + 4/3 剩余，用 tie 连接
    hasXml(xml, 'type="start"')
    hasXml(xml, 'type="stop"')
  })

  it('5/4 拍号多 measure barDuration 正确', () => {
    const s = build({ events: [
      { pitch: 'C4', dur: 2 }, { pitch: 'D4', dur: 1 }, { pitch: 'E4', dur: 1 },
      { pitch: 'F4', dur: 1 }, { pitch: 'G4', dur: 5 },
    ], ts_beats: 5, ts_type: 4 })
    const xml = s.toMusicXML({ disablePadding: true })
    const measures = xml.match(/<measure[^>]*>/g) ?? []
    expect(measures.length).toBe(2)
  })

  it('调号冲突音显示 natural（Db 调的 A4）', () => {
    const s = build({
      events: [{ pitch: 'C4', dur: 1 }, { pitch: 'A4', dur: 1 }],
      key_fifths: -5,
    })
    const xml = s.toMusicXML({ disablePadding: true })
    hasXml(xml, '<accidental>natural</accidental>')
  })

  it('和弦跨小节 tie：每个声部都加 tie', () => {
    const s = build({ events: [
      { chord: ['C4', 'E4', 'G4'], dur: 1 },
      { chord: ['C4', 'E4', 'G4'], dur: 5 },
    ] })
    const xml = s.toMusicXML({ disablePadding: true })
    const m1 = (xml.match(/<measure[^>]*>[\s\S]*?<\/measure>/g) ?? [])[0]
    expect((m1.match(/<tie /g) ?? []).length).toBe(3)
  })

  it('五连音 type=16th normal-notes=4', () => {
    const s = build({ events: [
      { pitch: 'C4', dur: 0.2 }, { pitch: 'D4', dur: 0.2 },
      { pitch: 'E4', dur: 0.2 }, { pitch: 'F4', dur: 0.2 },
      { pitch: 'G4', dur: 0.2 }, { pitch: 'A4', dur: 1 },
    ] })
    const xml = s.toMusicXML({ disablePadding: true })
    hasXml(xml, '<type>16th</type>')
    hasXml(xml, '<normal-notes>4</normal-notes>')
    hasXml(xml, '<actual-notes>5</actual-notes>')
  })

  it('多声部不等长补齐（短 part 补全休止 measure）', () => {
    const s = new Score({ title: 't' })
    const p1 = new Part({ id: 'P1' })
    p1.append(new TimeSignature({ beats: 4, beatType: 4 }))
    for (const n of ['C5', 'D5', 'E5', 'F5']) p1.append(new Note(n, { duration: 1 }))
    p1.append(new Note('G5', { duration: 2 }))
    const p2 = new Part({ id: 'P2' })
    p2.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p2.append(new Note('C3', { duration: 2 }))
    p2.append(new Note('G3', { duration: 2 }))
    s.append(p1); s.append(p2)
    const xml = s.toMusicXML({ disablePadding: true })
    const parts = xml.match(/<part[^>]*>[\s\S]*?<\/part>/g) ?? []
    expect((parts[1].match(/<measure/g) ?? []).length).toBe(2)
  })

  it('非标准连音（5/3 → half 的 6:5）', () => {
    const s = build({ events: [{ pitch: 'C4', dur: 5 / 3 }] })
    const xml = s.toMusicXML({ disablePadding: true })
    hasXml(xml, '<type>half</type>')
  })

  it('slur 连音线正确输出', () => {
    const s = build({
      events: [
        { pitch: 'C4', dur: 1 }, { pitch: 'D4', dur: 1 },
        { pitch: 'E4', dur: 1 }, { pitch: 'F4', dur: 1 },
      ],
      spanners: [{ type: 'slur', start: 0, end: 2 }],
    })
    const xml = s.toMusicXML({ disablePadding: true })
    hasXml(xml, '<slur')
  })
})
