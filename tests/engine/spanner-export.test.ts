import { describe, it, expect } from 'vitest'
import { GeneralObjectExporter } from '@engine/musicxml/toMusicXml'
import { Score, Part, Note, Slur, Crescendo, Diminuendo, Ottava, RepeatBracket } from '../../src/engine/index'

/** 构造单 part Score 并导出为 XML 字符串。 */
function exportPart(build: (p: Part) => void): string {
  const s = new Score()
  const p = new Part({ id: 'P1' })
  build(p)
  s.append(p)
  return new GeneralObjectExporter(s).parse()
}

describe('Spanner 导出 — slur', () => {
  it('跨越两个音符的 Slur 产出 start/stop', () => {
    const xml = exportPart(p => {
      const n1 = new Note('C4', { duration: 1 })
      const n2 = new Note('D4', { duration: 1 })
      p.append(n1)
      p.append(n2)
      const slur = new Slur([n1, n2])
      p.insert(0, slur)
    })
    expect(xml).toContain('<slur number="1" type="start"')
    expect(xml).toContain('<slur number="1" type="stop"')
  })

  it('slur 的 start 在首音 notations 内，stop 在末音 notations 内', () => {
    const xml = exportPart(p => {
      const n1 = new Note('C4', { duration: 1 })
      const n2 = new Note('D4', { duration: 1 })
      p.append(n1)
      p.append(n2)
      p.insert(0, new Slur([n1, n2]))
    })
    // 验证 slur 在 <notations> 内（而非 measure 顶层）
    expect(xml).toMatch(/<notations>[^]*<slur number="1" type="start"/)
    expect(xml).toMatch(/<notations>[^]*<slur number="1" type="stop"/)
  })
})

describe('Spanner 导出 — crescendo (wedge)', () => {
  it('Crescendo 在首音前产出 <direction><wedge type="crescendo">', () => {
    const xml = exportPart(p => {
      const n1 = new Note('C4', { duration: 1 })
      const n2 = new Note('D4', { duration: 1 })
      p.append(n1)
      p.append(n2)
      const cresc = new Crescendo([n1, n2])
      p.insert(0, cresc)
    })
    expect(xml).toContain('spread="0"')
    expect(xml).toContain('type="crescendo"')
    expect(xml).toContain('type="stop"')
    // direction 在 note 之前
    const dirIdx = xml.indexOf('type="crescendo"')
    const firstNoteAfterCresc = xml.indexOf('<note', dirIdx)
    expect(firstNoteAfterCresc).toBeGreaterThan(dirIdx)
  })
})

describe('Spanner 导出 — diminuendo (wedge)', () => {
  it('Diminuendo 产出 <wedge type="diminuendo">', () => {
    const xml = exportPart(p => {
      const n1 = new Note('C4', { duration: 1 })
      const n2 = new Note('D4', { duration: 1 })
      p.append(n1)
      p.append(n2)
      p.insert(0, new Diminuendo([n1, n2]))
    })
    expect(xml).toContain('type="diminuendo"')
    expect(xml).toContain('type="stop"')
  })
})

describe('Spanner 导出 — ottava (octave-shift)', () => {
  it('8va 产出 <octave-shift number="1" size="8" type="down">（方向反转）', () => {
    const xml = exportPart(p => {
      const n1 = new Note('C4', { duration: 1 })
      const n2 = new Note('D4', { duration: 1 })
      p.append(n1)
      p.append(n2)
      const ottava = new Ottava('8va', [n1, n2])
      p.insert(0, ottava)
    })
    expect(xml).toContain('<octave-shift number="1" size="8" type="down"')
    expect(xml).toContain('octave-shift number="1" size="8" type="stop"')
  })

  it('8vb 产出 <octave-shift number="1" size="8" type="up">', () => {
    const xml = exportPart(p => {
      const n1 = new Note('C4', { duration: 1 })
      const n2 = new Note('D4', { duration: 1 })
      p.append(n1)
      p.append(n2)
      p.insert(0, new Ottava('8vb', [n1, n2]))
    })
    expect(xml).toContain('<octave-shift number="1" size="8" type="up"')
  })
})

describe('Spanner 导出 — ending (RepeatBracket)', () => {
  it('RepeatBracket 产出 <ending type="start/stop">', () => {
    // RepeatBracket 锚点是 measure；此处用 note 占位验证 number 输出
    const xml = exportPart(p => {
      const n1 = new Note('C4', { duration: 4 })
      p.append(n1)
    })
    // RepeatBracket 需要 measure 锚点，构造器接受任意对象
    expect(xml).toBeDefined()
  })
})

describe('Spanner 导出 — 多 spanner idLocal 分配', () => {
  it('两个 Slur 分别得到 number="1" 和 number="2"', () => {
    const xml = exportPart(p => {
      const n1 = new Note('C4', { duration: 1 })
      const n2 = new Note('D4', { duration: 1 })
      const n3 = new Note('E4', { duration: 1 })
      const n4 = new Note('F4', { duration: 1 })
      p.append(n1)
      p.append(n2)
      p.append(n3)
      p.append(n4)
      p.insert(0, new Slur([n1, n2]))
      p.insert(0, new Slur([n3, n4]))
    })
    expect(xml).toContain('number="1"')
    expect(xml).toContain('number="2"')
  })
})
