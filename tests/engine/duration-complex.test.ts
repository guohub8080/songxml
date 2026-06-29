import { describe, it, expect } from 'vitest'
import { Duration, quarterConversion, durationTupleFromQuarterLength } from '@engine/duration/Duration'
import { Fraction } from '@engine/common/Fraction'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { TimeSignature } from '@engine/meter/TimeSignature'

/**
 * complex duration 分解 + splitAtDurations 导出测试。
 *
 * 对照 duration.py:470 quarterConversion + toMusicXml.py:2681 splitAtDurations：
 * - 无法用单个 type+dots 表示的时值（如 1.25q）应分解为多组件
 * - 导出时 complex 元素应拆成多个标准音值 note，Note 用 tie 链连接
 */

describe('quarterConversion（时值多组件分解，对照 duration.py:470）', () => {
  it('单个 type+dots 精确匹配返回单组件', () => {
    expect(quarterConversion(1).components.map(c => c.type)).toEqual(['quarter'])
    expect(quarterConversion(1.5).components.map(c => [c.type, c.dots])).toEqual([['quarter', 1]])
    expect(quarterConversion(0.75).components.map(c => [c.type, c.dots])).toEqual([['eighth', 1]])
    expect(quarterConversion(2).components.map(c => c.type)).toEqual(['half'])
  })

  it('1.25q → [quarter, 16th]', () => {
    const comps = quarterConversion(1.25).components
    expect(comps.map(c => [c.type, c.dots])).toEqual([['quarter', 0], ['16th', 0]])
    expect(comps.reduce((s, c) => s + c.quarterLength.toNumber(), 0)).toBe(1.25)
  })

  it('2.5q → [half, eighth]', () => {
    const comps = quarterConversion(2.5).components
    expect(comps.map(c => [c.type, c.dots])).toEqual([['half', 0], ['eighth', 0]])
  })

  it('3.25q → [half, quarter, 16th]', () => {
    const comps = quarterConversion(3.25).components
    expect(comps.map(c => [c.type, c.dots])).toEqual([
      ['half', 0], ['quarter', 0], ['16th', 0],
    ])
  })

  it('0q → [zero]', () => {
    expect(quarterConversion(0).components.map(c => c.type)).toEqual(['zero'])
  })

  it('1/3 → 单组件 eighth + tuplet 3/2', () => {
    const r = quarterConversion(1 / 3)
    expect(r.components.map(c => c.type)).toEqual(['eighth'])
    expect(r.tuplet).not.toBeNull()
    expect(r.tuplet!.numberNotesActual).toBe(3)
    expect(r.tuplet!.numberNotesNormal).toBe(2)
  })

  it('Fraction 1.25 与数字 1.25 一致', () => {
    const fromNum = quarterConversion(1.25).components
    const fromFrac = quarterConversion(new Fraction(5, 4)).components
    expect(fromNum.length).toBe(fromFrac.length)
    expect(fromNum.map(c => c.type)).toEqual(fromFrac.map(c => c.type))
  })
})

describe('Duration._updateComponents（complex 组件自动生成）', () => {
  it('1.25q 的 Duration 是 complex，含 2 个组件', () => {
    const d = new Duration(1.25)
    expect(d.type).toBe('complex')
    expect(d.components.length).toBe(2)
    expect(d.components.map(c => c.type)).toEqual(['quarter', '16th'])
  })

  it('1.5q 的 Duration 是 quarter（附点），单组件', () => {
    const d = new Duration(1.5)
    expect(d.type).toBe('quarter')
    expect(d.components.length).toBe(1)
    expect(d.components[0].dots).toBe(1)
  })

  it('2.5q 的 Duration 是 complex，含 [half, eighth]', () => {
    const d = new Duration(2.5)
    expect(d.type).toBe('complex')
    expect(d.components.map(c => c.type)).toEqual(['half', 'eighth'])
  })
})

describe('splitAtDurations 导出拆分（对照 toMusicXml.py:2681）', () => {
  /**
   * 构造一个跨小节的长 rest（makeTies 切分后产生 1.25q 的 complex rest），
   * 验证导出时被拆成 quarter + 16th 两个 rest。
   */
  it('跨小节 rest 的 complex 时值被拆成多个标准音值', () => {
    const s = new Score({ title: 'Complex Rest' })
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    // 前 4 拍填满第 1 小节
    p.append(new Note('C4', { duration: 4 }))
    // 一个 5.25 拍的 rest：第 2 小节装 4 拍，剩 1.25 拍进第 3 小节（complex）
    p.append(new Rest({ duration: 5.25 }))
    p.append(new Note('E4', { duration: 1 }))
    s.append(p)

    const xml = s.toMusicXML({ disablePadding: true })
    // 第 3 小节应有：REST(quarter) + REST(16th) + E4
    // 提取所有 <measure> 并检查第 3 个小节
    const measureMatches = xml.match(/<measure[^>]*>[\s\S]*?<\/measure>/g)
    expect(measureMatches).not.toBeNull()
    const measures = measureMatches!
    expect(measures.length).toBe(3)
    // 第 3 小节：应有 2 个可见 <rest/> + 1 个 E4 音符（不计尾部 hidden padding rest）
    const m3 = measures[2]
    // 按 note 块统计非 padding rest（hidden rest 的 note 标签带 print-object="no"）
    const noteBlocks3 = m3.match(/<note(?:\s[^>]*)?>[\s\S]*?<\/note>/g) ?? []
    const visibleRestCount = noteBlocks3.filter(nb => nb.includes('<rest') && !nb.includes('print-object="no"')).length
    expect(visibleRestCount).toBe(2)
    // 第 3 小节的两个 rest 的 type 分别是 quarter 和 16th
    expect(m3).toContain('<type>quarter</type>')
    expect(m3).toContain('<type>16th</type>')
    // 不应出现 type 缺失（inexpressible）
    const noteBlocks = m3.match(/<note>[\s\S]*?<\/note>/g) ?? []
    for (const nb of noteBlocks) {
      expect(nb).toContain('<type>')
    }
  })

  /**
   * 验证 complex Note（非 rest）拆分时用 tie 链连接。
   * 一个 2.5 拍的长音跨小节时，complex 部分应拆成多个带 tie 的音。
   */
  it('complex Note 拆分用 tie 链连接', () => {
    const s = new Score({ title: 'Complex Note Tie' })
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    // 1 拍 + 5.25 拍长音：第 1 小节 1+3=4，第 2 小节 2.25(complex) ...
    // 简化：直接造一个产生 complex 的场景
    p.append(new Note('C4', { duration: 1 }))
    p.append(new Note('D4', { duration: 5.25 }))  // 跨小节 + 末端 complex
    s.append(p)

    const xml = s.toMusicXML({ disablePadding: true })
    // 第 2 小节 D4 应是 [D4 dotted-quarter? 不，2.25=half(2)+16th? no: 2.25 在 4/4 内]
    // 2.25q = 2(无点 half 不行，2.25 不能单 type) → quarter(1)+quarter(1)+16th(0.25)? 
    // quarterConversion(2.25): dottedMatch 失败，最大无点 ≤2.25 = half(2)，余 0.25=16th → [half,16th]
    // 但 makeTies 先在 barline 切：D4 从 offset 1，长 5.25，end 6.25
    //   m1: 1→4, qLenWithin=3 → left D4 ql=3 (dotted-half), right ql=2.25 进 m2
    //   m2 的 D4 ql=2.25 = complex → splitAtDurations → [half(2), 16th(0.25)] tie 链
    const measureMatches = xml.match(/<measure[^>]*>[\s\S]*?<\/measure>/g)
    expect(measureMatches).not.toBeNull()
    const m2 = measureMatches![1]
    // 应含 D4 的 tie start + D4 的 tie stop，且 type half + 16th
    expect(m2).toContain('<type>half</type>')
    expect(m2).toContain('<type>16th</type>')
    // tie 链：start 和 stop 都应出现
    expect(m2).toContain('type="start"')
    expect(m2).toContain('type="stop"')
  })

  it('disablePadding=false（默认）仍补尾，且不影响 complex 拆分', () => {
    const s = new Score({ title: 'Default Pad' })
    const p = new Part({ id: 'P1' })
    p.append(new TimeSignature({ beats: 4, beatType: 4 }))
    p.append(new Note('C4', { duration: 4 }))
    p.append(new Rest({ duration: 5.25 }))
    s.append(p)

    const xml = s.toMusicXML()  // 默认补尾
    // complex rest 仍应被拆（第 3 小节有 quarter+16th），且补尾 rest 也在
    expect(xml).toContain('<type>quarter</type>')
    expect(xml).toContain('<type>16th</type>')
  })
})
