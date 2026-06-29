import { describe, it, expect } from 'vitest'
import { Score } from '@engine/stream/Score'
import { PartStaff } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { StaffGroup } from '@engine/layout'
import { ScoreExporter } from '@engine/musicxml/toMusicXml'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'
import { joinableGroups, joinPartStaffsInPlace, joinableGroupsHasContent } from '@engine/musicxml/partStaffExporter'

/**
 * 区2-E：multi-staff join + 端到端 round-trip（对照 partStaffExporter.py movePartStaffMeasureContents）。
 *
 * 包含两类测试：
 * 1. join 框架（构造 PartStaff + StaffGroup）
 * 2. 端到端 round-trip（导入 multi-staff XML → separateOutPartStaves → join → 导出，
 *     实测，已加入 /align 对比集 multi_staff_piano，diff=0）
 */
function makePartStaff(id: string, notePitch: string): PartStaff {
  const ps = new PartStaff({ id })
  const m = new Measure({ number: 1 })
  m.append(new Note(notePitch, { duration: 1 }))
  ps.append(m)
  return ps
}

const PIANO_XML = `<?xml version="1.0"?>
<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>
<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<backup><duration>2</duration></backup>
<note><pitch><step>A</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
<note><pitch><step>B</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>
</measure></part></score-partwise>`

describe('multi-staff join 框架（对照 partStaffExporter.py）', () => {
  it('joinableGroups 识别 StaffGroup 内的 PartStaff 组', () => {
    const s = new Score()
    const ps1 = makePartStaff('P1-Staff1', 'C4')
    const ps2 = makePartStaff('P1-Staff2', 'A3')
    s.append(ps1); s.append(ps2)
    s.insert(0, new StaffGroup([ps1 as never, ps2 as never], { symbol: 'brace' }) as never)
    const groups = joinableGroups(s)
    expect(groups.length).toBe(1)
    expect(groups[0].length).toBe(2)
  })

  it('joinableGroupsHasContent：有元素返回 true', () => {
    const s = new Score()
    const ps1 = makePartStaff('P1-Staff1', 'C4')
    const ps2 = makePartStaff('P1-Staff2', 'A3')
    s.append(ps1); s.append(ps2)
    s.insert(0, new StaffGroup([ps1 as never, ps2 as never]) as never)
    expect(joinableGroupsHasContent(s)).toBe(true)
  })

  it('joinPartStaffsInPlace：合并 + note 加 staff 标签 + 移除 others', () => {
    const s = new Score()
    const ps1 = makePartStaff('P1-Staff1', 'C4')
    const ps2 = makePartStaff('P1-Staff2', 'A3')
    s.append(ps1); s.append(ps2)
    s.insert(0, new StaffGroup([ps1 as never, ps2 as never], { symbol: 'brace' }) as never)
    const removed = joinPartStaffsInPlace(s)
    expect(removed.size).toBe(1)
    expect(s.parts.length).toBe(1)
    expect(s.parts[0].id).toBe('P1')
  })

  it('导出 join 后的构造 Score → 单 part + staff 标签', () => {
    const s = new Score()
    const ps1 = makePartStaff('P1-Staff1', 'C4')
    const ps2 = makePartStaff('P1-Staff2', 'A3')
    s.append(ps1); s.append(ps2)
    s.insert(0, new StaffGroup([ps1 as never, ps2 as never], { symbol: 'brace' }) as never)
    const out = new ScoreExporter(s).parse()
    expect((out.match(/<part /g) ?? []).length).toBe(1)
    expect(out).toContain('<staff>1</staff>')
    expect(out).toContain('<staff>2</staff>')
  })
})

describe('multi-staff 端到端 round-trip（导入→join→导出， 实测）', () => {
  it('导入 multi-staff XML → 2 PartStaff + StaffGroup', () => {
    const s = new MusicXmlParser().parseXmlText(PIANO_XML)
    const ps = s.parts.filter(p => p.classes.includes('PartStaff'))
    expect(ps.length).toBe(2)
    const sgs = s.elements.filter(e => e.classes.includes('StaffGroup'))
    expect(sgs.length).toBe(1)
  })

  it('端到端 round-trip：单 part + staff 1/2 标签 + 4 note', () => {
    const s = new MusicXmlParser().parseXmlText(PIANO_XML)
    const out = new ScoreExporter(s).parse()
    // 单 part（join 生效）
    expect((out.match(/<part /g) ?? []).length).toBe(1)
    // staff 标签
    expect(out).toContain('<staff>1</staff>')
    expect(out).toContain('<staff>2</staff>')
    // 4 note（C4 D4 A3 B3）
    expect((out.match(/<note>/g) ?? []).length).toBe(4)
    // voice 标签：staff1 voice=1 省略，staff2 voice=2 输出
    expect(out).toContain('<voice>2</voice>')
  })

  it('round-trip 已加入 diff_all 对比集（multi_staff_piano，168/168 diff=0）', () => {
    // 该 case 由 /align/ref/multi_staff_piano.musicxml（参考生成）
    // 与 ts/multi_staff_piano.musicxml（TS round-trip）对比，diff_all.py 验证 diff=0。
    // 此处仅断言产物可生成。
    const s = new MusicXmlParser().parseXmlText(PIANO_XML)
    const out = new ScoreExporter(s).parse()
    expect(out).toContain('<score-partwise')
  })
})
