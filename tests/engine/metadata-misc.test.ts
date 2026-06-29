import { describe, it, expect } from 'vitest'
import { Metadata } from '@engine/metadata'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import { DateSingle, DateRelative } from '@engine/metadata/primitives'

/**
 * 区1-续：Metadata <miscellaneous> + 真索引访问 + date 用 DateSingle。
 *
 * 实测（对照）：
 *   md.localeOfComposition='Rome'; md.dedicatedTo='X'; md.commissionedBy='Y';
 *   md.opusNumber='BWV1'; md.date='1808/5/12'
 *   → <miscellaneous>
 *       <miscellaneous-field name="humdrum:OPC">Rome</miscellaneous-field>
 *       <miscellaneous-field name="humdrum:ODE">X</miscellaneous-field>
 *       <miscellaneous-field name="humdrum:OCO">Y</miscellaneous-field>
 *       <miscellaneous-field name="humdrum:OPS">BWV1</miscellaneous-field>
 *       <miscellaneous-field name="dcterms:created">1808/05/12</miscellaneous-field>
 *     </miscellaneous>
 */
describe('Metadata <miscellaneous> 导出（对照 metadataToMiscellaneous）', () => {
  it('localeOfComposition/dedicatedTo/commissionedBy/opusNumber/date → misc fields', () => {
    const md = new Metadata()
    md.localeOfComposition = 'Rome'
    md.dedicatedTo = 'X'
    md.commissionedBy = 'Y'
    md.opusNumber = 'BWV1'
    md.date = '1808/5/12'
    const xml = renderToXmlFragment(md.toElements() as never)
    expect(xml).toContain('<miscellaneous>')
    expect(xml).toContain('<miscellaneous-field name="humdrum:OPC">Rome</miscellaneous-field>')
    expect(xml).toContain('<miscellaneous-field name="humdrum:ODE">X</miscellaneous-field>')
    expect(xml).toContain('<miscellaneous-field name="humdrum:OCO">Y</miscellaneous-field>')
    expect(xml).toContain('<miscellaneous-field name="humdrum:OPS">BWV1</miscellaneous-field>')
    expect(xml).toContain('<miscellaneous-field name="dcterms:created">1808/05/12</miscellaneous-field>')
  })

  it('misc 挂在 identification 内', () => {
    const md = new Metadata({ composer: 'Bach' })
    md.opusNumber = 'BWV1'
    const xml = renderToXmlFragment(md.toElements() as never)
    // identification 内既有 creator 又有 miscellaneous
    expect(xml).toMatch(/<identification>.*<miscellaneous>.*<\/miscellaneous>.*<\/identification>/s)
  })

  it('title/composer/copyright 不进 misc（已单独发）', () => {
    const md = new Metadata({ title: 'T', composer: 'Bach', copyright: 'PD' })
    const xml = renderToXmlFragment(md.toElements() as never)
    expect(xml).not.toContain('miscellaneous')
  })
})

describe('Metadata 真索引访问（对照 md["dcterms:title"]）', () => {
  it('get/getValue 支持 namespace:name', () => {
    const md = new Metadata({ title: 'My Title' })
    expect(md.getValue('dcterms:title')[0].toString()).toBe('My Title')
    expect(md.get('dcterms:title')[0].toString()).toBe('My Title')
  })
  it('asMapping() 支持 [] 真索引访问', () => {
    const md = new Metadata({ title: 'Hi' })
    const m = md.asMapping()
    expect(m['dcterms:title'][0].toString()).toBe('Hi')
    m['dcterms:description'] = ['desc']
    expect(md.getValue('dcterms:description')[0].toString()).toBe('desc')
  })
  it('uniqueNameToNamespaceName', () => {
    expect(Metadata.uniqueNameToNamespaceName('librettist')).toBe('marcrel:LBT')
    expect(Metadata.uniqueNameToNamespaceName('localeOfComposition')).toBe('humdrum:OPC')
  })
})

describe('Metadata date 用真 DateSingle', () => {
  it('string → DateSingle 内部，getter 返回 str', () => {
    const md = new Metadata()
    md.date = '1808/5/12'
    expect(md.date).toBe('1808/05/12')
  })
  it('DateSingle 对象可直接赋值', () => {
    const md = new Metadata()
    md.date = new DateSingle('1808/5/12', 'approximate')
    expect(md.date).toBe('1808/05/12')
  })
  it('DateRelative 对象（misc 输出含 "or earlier"）', () => {
    const md = new Metadata()
    md.date = new DateRelative('1689', 'onorbefore')
    expect(md.date).toBe('1689/--/-- or earlier')
    // misc 输出 dcterms:created
    const xml = renderToXmlFragment(md.toElements() as never)
    expect(xml).toContain('<miscellaneous-field name="dcterms:created">1689/--/-- or earlier</miscellaneous-field>')
  })
})
