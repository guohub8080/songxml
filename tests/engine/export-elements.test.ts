import { describe, it, expect } from 'vitest'
import { Score } from '@engine/stream/Score'
import { Part } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { NoChord } from '@engine/harmony/ChordSymbol'
import { TempoText, MetricModulation, MetronomeMark } from '@engine/tempo'
import { ArpeggioMarkSpanner } from '@engine/expressions/Ornaments'
import { ScoreExporter } from '@engine/musicxml/toMusicXml'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'

/**
 * 区2-D：缺失元素类型导出（NoChord/TempoText/MetricModulation/ArpeggioMarkSpanner）。
 *
 * 实测：
 *   NoChord() → <harmony><root><root-step text="">C</root-step></root>
 *               <kind text="N.C.">none</kind></harmony>
 *   TempoText('Allegro') → <direction><direction-type>
 *               <words font-weight="bold">Allegro</words></direction-type></direction>
 *   MetricModulation → <metronome parentheses="no"><beat-unit>quarter</beat-unit>
 *               <beat-unit>eighth</beat-unit></metronome>
 *   ArpeggioMarkSpanner → <arpeggiate number="1" />
 */
function render(score: Score): string {
  return new ScoreExporter(score).parse()
}

describe('NoChord 导出（对照 toMusicXml.py:5696 noChordToXml）', () => {
  it('默认 N.C. → harmony none', () => {
    const nc = new NoChord()
    const xml = renderToXmlFragment(nc.toElement())
    expect(xml).toBe('<harmony><root><root-step text="">C</root-step></root><kind text="N.C.">none</kind></harmony>')
  })
  it('自定义文本 NC', () => {
    const nc = new NoChord('NC')
    const xml = renderToXmlFragment(nc.toElement())
    expect(xml).toContain('<kind text="NC">none</kind>')
  })
  it('round-trip：NoChord 在 measure 内', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 })
    m.append(new Note('C4', { duration: 1 }))
    m.append(new NoChord())
    p.append(m); s.append(p)
    const xml = render(s)
    expect(xml).toContain('<kind text="N.C.">none</kind>')
  })
})

describe('TempoText 导出（对照 toMusicXml.py tempoIndicationToXml）', () => {
  it('Allegro → direction/words bold', () => {
    const tt = new TempoText('Allegro')
    const xml = renderToXmlFragment(tt.toElement())
    expect(xml).toBe('<direction placement="above"><direction-type><words font-weight="bold">Allegro</words></direction-type></direction>')
  })
  it('round-trip：TempoText 在 measure 内', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 })
    m.append(new TempoText('Adagio'))
    m.append(new Note('C4', { duration: 1 }))
    p.append(m); s.append(p)
    const xml = render(s)
    expect(xml).toContain('<words font-weight="bold">Adagio</words>')
  })
})

describe('MetricModulation 导出（对照 toMusicXml.py:6479）', () => {
  it('两个 beat-unit，parentheses=no', () => {
    const mm = new MetricModulation()
    mm.oldMetronome = new MetronomeMark({ number: 60 })
    mm.newMetronome = new MetronomeMark({ number: 120, beatUnit: 'eighth' })
    const xml = renderToXmlFragment(mm.toElement())
    expect(xml).toContain('<metronome parentheses="no">')
    expect(xml).toContain('<beat-unit>quarter</beat-unit>')
    expect(xml).toContain('<beat-unit>eighth</beat-unit>')
  })
})

describe('ArpeggioMarkSpanner（对照 expressions.py:2834）', () => {
  it('toStartElement → arpeggiate number=1', () => {
    const arp = new ArpeggioMarkSpanner()
    const xml = renderToXmlFragment(arp.toStartElement())
    expect(xml).toBe('<arpeggiate number="1" />')
  })
  it('non-arpeggio type', () => {
    const arp = new ArpeggioMarkSpanner(undefined, 'non-arpeggio')
    const xml = renderToXmlFragment(arp.toStartElement())
    expect(xml).toBe('<non-arpeggiate type="top" />')
  })
  it('非法 type 抛错', () => {
    expect(() => new ArpeggioMarkSpanner(undefined, 'bad' as never)).toThrow()
  })
})
