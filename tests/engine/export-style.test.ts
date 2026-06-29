import { describe, it, expect } from 'vitest'
import { Score } from '@engine/stream/Score'
import { Part } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { TrebleClef } from '@engine/clef/Clef'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { ScoreExporter } from '@engine/musicxml/toMusicXml'
import { normalizeColor } from '@engine/musicxml/exportStyle'

/**
 * 区2-A：导出侧 style helper（对照 toMusicXml.py:790 XMLExporterBase set* 系列）。
 *
 * 实测：
 *   n.style.color='red' → color="#FF0000"
 *   n.style.absoluteX=10 → default-x="10.0"
 */
function render(score: Score): string {
  return new ScoreExporter(score).parse()
}

describe('normalizeColor（对照 toMusicXml.py:125）', () => {
  it('颜色名 → hex 大写', () => {
    expect(normalizeColor('red')).toBe('#FF0000')
    expect(normalizeColor('blue')).toBe('#0000FF')
  })
  it('hex → 大写', () => {
    expect(normalizeColor('#00ff00')).toBe('#00FF00')
  })
  it('空串原样', () => {
    expect(normalizeColor('')).toBe('')
  })
})

describe('Note 导出 style（对照 toMusicXml.py noteToXml）', () => {
  it('color → 规范化 hex', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); const n = new Note('C4', { duration: 1 })
    ;(n as unknown as { style: { color: string } }).style = { color: 'red' }
    m.append(n); p.append(m); s.append(p)
    const xml = render(s)
    expect(xml).toContain('color="#FF0000"')
  })
  it('default-x/relative-x', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); const n = new Note('C4', { duration: 1 })
    ;(n as unknown as { style: { absoluteX: number; relativeY: number } }).style = { absoluteX: 10, relativeY: 5 }
    m.append(n); p.append(m); s.append(p)
    const xml = render(s)
    expect(xml).toContain('default-x="10"')
    expect(xml).toContain('relative-y="5"')
  })
  it('无 style 时不输出 style 属性（不影响 167/167）', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); m.append(new Note('C4', { duration: 1 }))
    p.append(m); s.append(p)
    const xml = render(s)
    expect(xml).not.toContain('color=')
    expect(xml).not.toContain('default-x=')
  })
})

describe('Rest/Clef/Time 导出 style', () => {
  it('Rest color', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); const r = new Rest({ duration: 1 })
    ;(r as unknown as { style: { color: string } }).style = { color: 'green' }
    m.append(r); p.append(m); s.append(p)
    expect(render(s)).toContain('color="#008000"')
  })
  it('Clef color', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); const c = new TrebleClef()
    ;(c as unknown as { style: { color: string } }).style = { color: 'blue' }
    m.append(c as never); p.append(m); s.append(p)
    expect(render(s)).toContain('color="#0000FF"')
  })
  it('TimeSignature color', () => {
    const s = new Score(); const p = new Part({ id: 'P1' })
    const m = new Measure({ number: 1 }); const ts = new TimeSignature(4, 4)
    ;(ts as unknown as { style: { color: string } }).style = { color: 'red' }
    m.append(ts as never); p.append(m); s.append(p)
    expect(render(s)).toContain('color="#FF0000"')
  })
})
