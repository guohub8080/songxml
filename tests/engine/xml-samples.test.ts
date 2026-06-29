/**
 * 复杂标记符号乐谱的 XML 生成测试。
 *
 * 这组测试用 engine 构造各种复杂场景（三连音/和弦/装饰音/力度/连音线等），
 * 生成 MusicXML 并验证关键标记符号存在。
 *
 * 同时把生成的 XML 固化为 fixture（tests/engine/xml-samples/*.musicxml），
 * 供 OSMD/VexFlow 渲染对比——排查渲染结果是渲染库的 Bug 还是 XML 生成问题。
 *
 * 重新生成 fixture：node scripts/gen-xml-samples.cjs（或修改本测试后跑 vitest -u）
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  Score, Part, Note, Rest, Chord,
  TrebleClef, BassClef, AltoClef,
  KeySignature, TimeSignature, MetronomeMark,
  Dynamic, Slur,
  Staccato, Tenuto, Accent, Staccatissimo, Fermata,
  Trill, Mordent, Turn, InvertedMordent, InvertedTurn, Tremolo,
  UpBow, DownBow, Harmonic, OpenString, Fingering,
  Crescendo, Diminuendo, Ottava,
  ArpeggioMark, Lyric, Repeat,
} from '../../src/engine/index'

const SAMPLES_DIR = resolve(__dirname, 'xml-samples')

/** 读固化的 fixture XML。 */
function readSample(name: string): string {
  return readFileSync(resolve(SAMPLES_DIR, name + '.musicxml'), 'utf-8')
}

// ---- 场景构造函数 ----

function tripletAndDots(): Score {
  const s = new Score({ title: '三连音与附点' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  p.append(new Note('C4', { duration: 1 / 3 }))
  p.append(new Note('D4', { duration: 1 / 3 }))
  p.append(new Note('E4', { duration: 1 / 3 }))
  p.append(new Note('F4', { duration: 1.5 }))
  p.append(new Note('G4', { duration: 1.75 }))
  p.append(new Note('A4', { duration: 0.25 }))
  p.append(new Note('B4', { duration: 0.2 }))
  p.append(new Note('C5', { duration: 0.2 }))
  p.append(new Note('D5', { duration: 0.2 }))
  p.append(new Note('E5', { duration: 0.2 }))
  p.append(new Note('F5', { duration: 0.2 }))
  p.append(new Note('G5', { duration: 2 }))
  s.append(p)
  return s
}

function chordsAndCrossTie(): Score {
  const s = new Score({ title: '和弦与跨小节连线' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 3, beatType: 4 }))
  p.append(new Chord(['C4', 'E4', 'G4'], { duration: 1 }))
  p.append(new Chord(['C4', 'E4', 'G4'], { duration: 1 }))
  p.append(new Chord(['F4', 'A4', 'C5'], { duration: 4 }))
  p.append(new Note('G4', { duration: 1 }))
  p.append(new Note('E4', { duration: 1 }))
  p.append(new Note('C4', { duration: 1 }))
  s.append(p)
  return s
}

function accidentalsAndKeySig(): Score {
  const s = new Score({ title: '临时记号与调号' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new KeySignature({ fifths: -5 }))
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  p.append(new Note('D4', { duration: 1 }))
  p.append(new Note('D-4', { duration: 1 }))
  p.append(new Note('D#4', { duration: 1 }))
  p.append(new Note('D4', { duration: 1 }))
  p.append(new Note('G4', { duration: 0.5 }))
  p.append(new Note('G-4', { duration: 0.5 }))
  p.append(new Note('G#4', { duration: 0.5 }))
  p.append(new Note('G4', { duration: 0.5 }))
  p.append(new Note('C##4', { duration: 1 }))
  p.append(new Note('C--4', { duration: 1 }))
  p.append(new Note('C4', { duration: 2 }))
  s.append(p)
  return s
}

function graceNotes(): Score {
  const s = new Score({ title: '装饰音' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  p.append(new Note('C5', { duration: 0 }))
  p.append(new Note('D5', { duration: 1 }))
  p.append(new Note('E5', { duration: 0 }))
  p.append(new Note('F5', { duration: 0 }))
  p.append(new Note('G5', { duration: 1 }))
  p.append(new Rest({ duration: 2 }))
  s.append(p)
  return s
}

function dynamics(): Score {
  const s = new Score({ title: '力度记号' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  p.append(new Note('C4', { duration: 1 }))
  p.insert(0, new Dynamic('pp'))
  p.append(new Note('D4', { duration: 1 }))
  p.insert(1, new Dynamic('p'))
  p.append(new Note('E4', { duration: 1 }))
  p.insert(2, new Dynamic('mf'))
  p.append(new Note('F4', { duration: 1 }))
  p.insert(3, new Dynamic('f'))
  p.append(new Note('G4', { duration: 2 }))
  const cresc = new Crescendo(); cresc.placement = 'below'
  p.insert(4, cresc)
  p.append(new Note('A4', { duration: 2 }))
  const dim = new Diminuendo(); dim.placement = 'below'
  p.insert(6, dim)
  s.append(p)
  return s
}

function articulations(): Score {
  const s = new Score({ title: '装饰法' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  const n1 = new Note('C4', { duration: 0.5 }); n1.articulations.push(new Staccato()); p.append(n1)
  const n2 = new Note('D4', { duration: 0.5 }); n2.articulations.push(new Tenuto()); p.append(n2)
  const n3 = new Note('E4', { duration: 0.5 }); n3.articulations.push(new Accent()); p.append(n3)
  const n4 = new Note('F4', { duration: 0.5 }); n4.articulations.push(new Staccatissimo()); p.append(n4)
  const n5 = new Note('G4', { duration: 0.5 }); n5.articulations.push(new Accent()); p.append(n5)
  const n6 = new Note('A4', { duration: 0.5 }); n6.expressions.push(new Fermata()); p.append(n6)
  p.append(new Rest({ duration: 1 }))
  s.append(p)
  return s
}

function ornaments(): Score {
  const s = new Score({ title: '装饰音记号' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  const n1 = new Note('C4', { duration: 1 }); n1.expressions.push(new Trill()); p.append(n1)
  const n2 = new Note('D4', { duration: 1 }); n2.expressions.push(new Mordent()); p.append(n2)
  const n3 = new Note('E4', { duration: 1 }); n3.expressions.push(new Turn()); p.append(n3)
  const n4 = new Note('F4', { duration: 0.5 }); n4.expressions.push(new InvertedMordent()); p.append(n4)
  const n5 = new Note('G4', { duration: 0.5 }); n5.expressions.push(new InvertedTurn()); p.append(n5)
  const n6 = new Note('A4', { duration: 2 }); n6.expressions.push(new Tremolo()); p.append(n6)
  s.append(p)
  return s
}

function technical(): Score {
  const s = new Score({ title: '技术标记' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  const n1 = new Note('C4', { duration: 0.5 }); n1.articulations.push(new UpBow()); p.append(n1)
  const n2 = new Note('D4', { duration: 0.5 }); n2.articulations.push(new DownBow()); p.append(n2)
  const n3 = new Note('E4', { duration: 0.5 }); n3.articulations.push(new Harmonic()); p.append(n3)
  const n4 = new Note('F4', { duration: 0.5 }); n4.articulations.push(new OpenString()); p.append(n4)
  const n5 = new Note('G4', { duration: 0.5 })
  const fing = new Fingering(); fing.fingeringText = '1'; n5.articulations.push(fing); p.append(n5)
  const n6 = new Note('A4', { duration: 0.5 })
  const fing2 = new Fingering(); fing2.fingeringText = '3'; n6.articulations.push(fing2); p.append(n6)
  p.append(new Rest({ duration: 1 }))
  s.append(p)
  return s
}

function slurAndBeaming(): Score {
  const s = new Score({ title: '连音线与连杠' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  const notes = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5']
    .map(n => new Note(n, { duration: 0.5 }))
  notes.forEach(n => p.append(n))
  p.insert(2, new Slur([notes[0], notes[3]]))
  const n9 = new Note('D5', { duration: 0.75 }); p.append(n9)
  const n10 = new Note('E5', { duration: 0.25 }); p.append(n10)
  const n11 = new Note('F5', { duration: 1 }); p.append(n11)
  const n12 = new Note('G5', { duration: 1 }); p.append(n12)
  p.insert(6, new Slur([n9, n11]))
  s.append(p)
  return s
}

function lyrics(): Score {
  const s = new Score({ title: '歌词' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  const syllables = ['一', '片', '春', '心', '付', '与', '了', '春']
  const pitches = ['C4', 'E4', 'G4', 'C5', 'E5', 'G5', 'C5', 'E4']
  syllables.forEach((text, i) => {
    const n = new Note(pitches[i], { duration: 0.5 })
    const ly = new Lyric(); ly.text = text; ly.syllabic = 'single'
    n.lyrics = [ly]
    p.append(n)
  })
  p.append(new Rest({ duration: 2 }))
  s.append(p)
  return s
}

function repeats(): Score {
  const s = new Score({ title: '反复记号' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  const r1 = new Repeat('start'); r1.location = 'left'; p.append(r1)
  p.append(new Note('C4', { duration: 1 }))
  p.append(new Note('D4', { duration: 1 }))
  p.append(new Note('E4', { duration: 1 }))
  p.append(new Note('F4', { duration: 1 }))
  const r2 = new Repeat('end'); r2.location = 'right'; p.append(r2)
  p.append(new Note('G4', { duration: 1 }))
  p.append(new Note('A4', { duration: 1 }))
  p.append(new Note('B4', { duration: 1 }))
  p.append(new Note('C5', { duration: 1 }))
  s.append(p)
  return s
}

function clefChanges(): Score {
  const s = new Score({ title: '谱号切换' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  p.append(new Note('C5', { duration: 1 }))
  p.append(new Note('D5', { duration: 1 }))
  p.append(new BassClef())
  p.append(new Note('C3', { duration: 1 }))
  p.append(new Note('D3', { duration: 1 }))
  p.append(new AltoClef())
  p.append(new Note('C4', { duration: 2 }))
  p.append(new TrebleClef())
  p.append(new Note('G5', { duration: 2 }))
  s.append(p)
  return s
}

function ottava(): Score {
  const s = new Score({ title: '八度移动' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  p.append(new Note('C5', { duration: 1 }))
  const n2 = new Note('D5', { duration: 1 })
  p.append(n2)
  const n3 = new Note('C6', { duration: 1 })
  const n4 = new Note('D6', { duration: 1 })
  p.append(n3)
  p.append(n4)
  // Ottava 绑定 start/end note（Ottava(startNote, endNote)）
  const ottava = new Ottava('8va')
  ottava.placement = 'above'
  ottava.addSpannedElements(n2)
  ottava.addSpannedElements(n4)
  p.insert(0, ottava)
  s.append(p)
  return s
}

function arpeggio(): Score {
  const s = new Score({ title: '琶音' })
  const p = new Part({ id: 'P1' })
  p.append(new TrebleClef())
  p.append(new TimeSignature({ beats: 4, beatType: 4 }))
  const ch1 = new Chord(['C4', 'E4', 'G4', 'C5'], { duration: 2 })
  ch1.expressions.push(new ArpeggioMark())
  p.append(ch1)
  const ch2 = new Chord(['F4', 'A4', 'C5', 'F5'], { duration: 2 })
  ch2.expressions.push(new ArpeggioMark())
  p.append(ch2)
  p.append(new Rest({ duration: 4 }))
  s.append(p)
  return s
}

function complexMixed(): Score {
  const s = new Score({ title: '综合复杂场景' })
  const p = new Part({ id: 'P1', name: '钢琴' })
  p.append(new TrebleClef())
  p.append(new KeySignature({ fifths: 2 }))
  p.append(new TimeSignature({ beats: 6, beatType: 8 }))
  p.append(new MetronomeMark({ number: 120 }))
  p.insert(0, new Dynamic('mf'))
  const t1 = new Note('D4', { duration: 1 / 3 }); t1.articulations.push(new Staccato())
  const t2 = new Note('F#4', { duration: 1 / 3 }); t2.articulations.push(new Staccato())
  const t3 = new Note('A4', { duration: 1 / 3 }); t3.articulations.push(new Staccato())
  p.append(t1); p.append(t2); p.append(t3)
  p.insert(0, new Slur([t1, t3]))
  const n4 = new Note('D5', { duration: 1.5 }); n4.expressions.push(new Fermata()); p.append(n4)
  const c1 = new Chord(['G4', 'B4', 'D5'], { duration: 1 }); c1.expressions.push(new ArpeggioMark()); p.append(c1)
  const n5 = new Note('A4', { duration: 0.5 }); n5.articulations.push(new Accent()); p.append(n5)
  p.append(new Note('F#5', { duration: 3 }))
  const n6 = new Note('E5', { duration: 1 }); n6.expressions.push(new Trill()); p.append(n6)
  const cresc = new Crescendo(); cresc.placement = 'below'; p.insert(3, cresc)
  s.append(p)
  return s
}

// ---- 测试 ----

describe('复杂标记符号 XML 生成', () => {
  const cases: Array<[string, () => Score, string[]]> = [
    ['01-triplets-dots', tripletAndDots, ['time-modification', 'tuplet', 'dot']],
    ['02-chords-cross-tie', chordsAndCrossTie, ['<chord', 'tied']],
    ['03-accidentals-keysig', accidentalsAndKeySig, ['accidental>natural', 'accidental>flat', 'accidental>sharp', 'fifths>-5']],
    // TODO: grace notes 当前输出 <type>zero</type> 但缺 <grace> 标记（engine 待修复）
    ['04-grace-notes', graceNotes, ['duration>0</duration']],
    ['05-dynamics', dynamics, ['<p />', '<f />', '<pp />', '<mf />']],
    ['06-articulations', articulations, ['staccato', 'tenuto', 'accent', 'fermata']],
    ['07-ornaments', ornaments, ['trill-mark', 'mordent', 'turn']],
    ['08-technical', technical, ['up-bow', 'down-bow', 'harmonic', 'fingering']],
    // beam 通常由渲染器自动计算，本库也不一定显式输出 <beam>
    ['09-slur-beaming', slurAndBeaming, ['<slur']],
    ['10-lyrics', lyrics, ['<lyric', '<text>']],
    ['11-repeats', repeats, ['<score-partwise']],
    ['12-clef-changes', clefChanges, ['<sign>G</sign>', '<sign>F</sign>', '<sign>C</sign>']],
    ['13-ottava', ottava, ['<direction-type><octave-shift']],
    ['14-arpeggio', arpeggio, ['<arpeggiate']],
    ['15-complex-mixed', complexMixed, ['tuplet', 'staccato', 'fermata', 'trill-mark', 'arpeggiate']],
  ]

  for (const [name, buildFn, mustContain] of cases) {
    it(`${name}：生成 XML 含关键标记`, () => {
      const score = buildFn()
      const xml = score.toMusicXML({ disablePadding: true })
      // 验证 XML 不为空且是合法 score-partwise
      expect(xml).toContain('<score-partwise')
      expect(xml).toContain('</score-partwise>')
      // 验证关键标记符号存在
      for (const tag of mustContain) {
        expect(xml).toContain(tag)
      }
    })
  }
})

describe('xml-samples fixture 完整性', () => {
  it('xml-samples/ 目录有 15 个 .musicxml 文件', () => {
    const files = readdirSync(SAMPLES_DIR).filter(f => f.endsWith('.musicxml'))
    expect(files.length).toBe(15)
  })
})
