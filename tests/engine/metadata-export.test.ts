import { describe, it, expect } from 'vitest'
import { Metadata } from '@engine/metadata'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'

/**
 * Metadata XML 导出测试。
 *
 * 期望值对照 Python 实际运行（/ref_metadata.py）：
 *   score(metadata: title=T, composer=Bach, movementName=Andante, movementNumber=3)
 *   → <work><work-title>T</work-title></work>
 *     <movement-number>3</movement-number>
 *     <movement-title>Andante</movement-title>
 *     <identification><creator type="composer">Bach</creator>...</identification>
 *
 * 关键：work / movement-number / movement-title / identification 在 score-partwise 下是
 * 直接并列子元素，无外层包裹（旧实现虚构的 identification-group 是非法标签）。
 */

/** 把 toElements 输出的 ReactElement 数组渲染成拼接字符串。 */
function renderElements(md: Metadata): string {
  return renderToXmlFragment(md.toElements() as never)
}

describe('Metadata XML 导出', () => {
  it('不再产出虚构的 identification-group 标签', () => {
    const md = new Metadata({ title: 'T', composer: 'Bach' })
    expect(renderToXmlFragment(md.toElement())).not.toContain('identification-group')
  })

  it('完整元数据：work / movement-number / movement-title / identification 并列', () => {
    const md = new Metadata({ title: 'T', composer: 'Bach', movementName: 'Andante', movementNumber: 3 })
    const xml = renderElements(md)
    // 顺序与参考一致：work → movement-number → movement-title → identification
    expect(xml).toContain('<work><work-title>T</work-title></work>')
    expect(xml).toContain('<movement-number>3</movement-number>')
    expect(xml).toContain('<movement-title>Andante</movement-title>')
    expect(xml).toContain('<identification><creator type="composer">Bach</creator></identification>')
  })

  it('movement-number 不再丢失（旧实现只有注释空块）', () => {
    const md = new Metadata({ movementNumber: 7 })
    const xml = renderElements(md)
    expect(xml).toContain('<movement-number>7</movement-number>')
  })

  it('movement-number 在 work 之后、movement-title 之前（参考顺序）', () => {
    const md = new Metadata({ title: 'T', movementName: 'M', movementNumber: 2 })
    const xml = renderElements(md)
    const idxWork = xml.indexOf('<work>')
    const idxNum = xml.indexOf('<movement-number>')
    const idxTitle = xml.indexOf('<movement-title>')
    expect(idxWork).toBeLessThan(idxNum)
    expect(idxNum).toBeLessThan(idxTitle)
  })

  it('只有 title 时仅输出 work', () => {
    const md = new Metadata({ title: 'Solo' })
    const xml = renderElements(md)
    expect(xml).toBe('<work><work-title>Solo</work-title></work>')
  })

  it('contributors 与 lyricist 都进 identification.creator', () => {
    const md = new Metadata()
    md.addContributor('composer', 'Mozart')
    md.lyricist = 'Da Ponte'
    const xml = renderElements(md)
    expect(xml).toContain('<creator type="composer">Mozart</creator>')
    expect(xml).toContain('<creator type="lyricist">Da Ponte</creator>')
  })

  it('copyright 进 identification.rights', () => {
    const md = new Metadata({ copyright: '© 2026' })
    const xml = renderElements(md)
    expect(xml).toContain('<identification>')
    expect(xml).toContain('<rights>© 2026</rights>')
  })

  it('creators 与 rights 合并到同一个 identification（不拆成多个）', () => {
    const md = new Metadata({ composer: 'Bach', copyright: 'PD' })
    const xml = renderElements(md)
    const identCount = (xml.match(/<identification>/g) ?? []).length
    expect(identCount).toBe(1)
    expect(xml).toContain('<creator type="composer">Bach</creator><rights>PD</rights>')
  })

  it('无任何元数据时返回空数组', () => {
    const md = new Metadata()
    expect(md.toElements()).toEqual([])
  })
})
