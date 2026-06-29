import { describe, it, expect } from 'vitest'
import { Score } from '@engine/stream/Score'
import { Part } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { Metadata } from '@engine/metadata'
import { TextBox } from '@engine/text'
import { ScoreExporter } from '@engine/musicxml/toMusicXml'

/**
 * 区2-C：ScoreExporter 接入 Metadata + setEncoding(supports) + textBoxToXmlCredit。
 *
 * 实测：Score 持有 Metadata → work/identification 走 metadata.toElements()；
 * encoding 含 <supports>（beam/stem/accidental）；TextBox → <credit><credit-words>。
 */
function render(score: Score): string {
  return new ScoreExporter(score).parse()
}

describe('ScoreExporter 接入 Metadata', () => {
  it('Score.metadata 存在时走 metadata.toElements', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); m.append(new Note('C4', { duration: 1 }))
    p.append(m); s.append(p)
    const md = new Metadata({ title: 'My Title' })
    md.composer = 'Bach'
    md.localeOfComposition = 'Rome'
    s.metadata = md
    const xml = render(s)
    expect(xml).toContain('<work-title>My Title</work-title>')
    expect(xml).toContain('<creator type="composer">Bach</creator>')
    // miscellaneous（来自 metadata）
    expect(xml).toContain('<miscellaneous-field name="humdrum:OPC">Rome</miscellaneous-field>')
  })

  it('无 Metadata 时回退 score.title/composer', () => {
    const s = new Score({ title: 'T', composer: 'C' })
    const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); m.append(new Note('C4', { duration: 1 }))
    p.append(m); s.append(p)
    const xml = render(s)
    expect(xml).toContain('<work-title>T</work-title>')
    expect(xml).toContain('<creator type="composer">C</creator>')
  })
})

describe('setEncoding <supports>（对照 toMusicXml.py:2460）', () => {
  it('encoding 含 beam/stem/accidental supports', () => {
    const s = new Score({ title: 'T' })
    const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); m.append(new Note('C4', { duration: 1 }))
    p.append(m); s.append(p)
    const xml = render(s)
    expect(xml).toContain('<supports element="beam" type="yes" />')
    expect(xml).toContain('<supports element="stem" type="yes" />')
    expect(xml).toContain('<supports element="accidental" type="yes" />')
  })
})

describe('textBoxToXmlCredit（对照 toMusicXml.py textBoxToXmlCredit）', () => {
  it('Score 上的 TextBox → <credit><credit-words>', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); m.append(new Note('C4', { duration: 1 }))
    p.append(m); s.append(p)
    const tb = new TextBox('Header Text')
    s.insert(0, tb as never)
    const xml = render(s)
    expect(xml).toContain('<credit')
    expect(xml).toContain('<credit-words')
    expect(xml).toContain('Header Text')
  })
  it('空 TextBox 不输出 credit', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); m.append(new Note('C4', { duration: 1 }))
    p.append(m); s.append(p)
    const tb = new TextBox('')
    s.insert(0, tb as never)
    const xml = render(s)
    expect(xml).not.toContain('<credit')
  })
})
