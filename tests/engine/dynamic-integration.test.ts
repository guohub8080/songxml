import { describe, it, expect } from 'vitest'
import { Score, Part, Note, TrebleClef, TimeSignature, Dynamic } from '../../src/engine/index'

describe('Dynamic 接入 makeNotation', () => {
  it('Dynamic 出现在 measure 里作为 <direction>', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TrebleClef())
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Dynamic('f'))
    p.append(new Note('D4', { duration: 1 }))
    p.append(new Note('E4', { duration: 1 }))
    p.append(new Note('F4', { duration: 1 }))
    s.append(p)
    const xml = s.toMusicXML()
    // Dynamic 产出 <direction>（placement 默认不输出，对照参考行为）
    expect(xml).toContain('<direction>')
    expect(xml).toContain('<dynamics default-x="-36" default-y="-80"><f /></dynamics>')
    expect(xml).toContain('<sound dynamics="88" />')  // py: f=0.7, int(0.7*127)=88（截断）
  })

  it('Dynamic 按 offset 放在正确位置（第3拍）', () => {
    const s = new Score()
    const p = new Part({ id: 'P1' })
    p.append(new TrebleClef())
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Note('C4', { duration: 2 }))  // offset 0-2
    p.append(new Dynamic('p'))                  // offset 2
    p.append(new Note('E4', { duration: 2 }))  // offset 2-4
    s.append(p)
    const xml = s.toMusicXML()
    expect(xml).toContain('<dynamics default-x="-36" default-y="-80"><p /></dynamics>')
    // py: p=0.35, 0.35*127≈44
    expect(xml).toContain('<sound dynamics="44" />')
  })
})
