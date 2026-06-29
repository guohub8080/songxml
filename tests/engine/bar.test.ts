import { describe, it, expect } from 'vitest'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import { Barline } from '@engine/bar/Barline'
import { Repeat } from '@engine/bar/Repeat'

describe('Barline', () => {
  it('默认 regular', () => {
    expect(renderToXmlFragment(new Barline().toElement()))
      .toBe('<barline location="right"><bar-style>regular</bar-style></barline>')
  })

  it('double → musicXML light-light', () => {
    expect(renderToXmlFragment(new Barline('double').toElement()))
      .toBe('<barline location="right"><bar-style>light-light</bar-style></barline>')
  })

  it('final → musicXML light-heavy', () => {
    expect(renderToXmlFragment(new Barline('final').toElement()))
      .toBe('<barline location="right"><bar-style>light-heavy</bar-style></barline>')
  })

  it('同义词 light-heavy → final', () => {
    const b = new Barline('light-heavy')
    expect(b.type).toBe('final')
    expect(b.musicXMLBarStyle()).toBe('light-heavy')
  })

  it('指定 location', () => {
    expect(renderToXmlFragment(new Barline('final', 'left').toElement()))
      .toBe('<barline location="left"><bar-style>light-heavy</bar-style></barline>')
  })

  it('未知类型抛错', () => {
    expect(() => new Barline('xxx')).toThrow()
  })
})

describe('Repeat', () => {
  it('start → left barline + repeat forward（无 bar-style， 实测）', () => {
    const xml = renderToXmlFragment(new Repeat('start').toElement())
    expect(xml).toBe('<barline location="left"><repeat direction="forward" /></barline>')
  })

  it('end → right barline + repeat backward（无 bar-style， 实测）', () => {
    const xml = renderToXmlFragment(new Repeat('end').toElement())
    expect(xml).toBe('<barline location="right"><repeat direction="backward" /></barline>')
  })

  it('end + times=3', () => {
    const xml = renderToXmlFragment(new Repeat('end', { times: 3 }).toElement())
    expect(xml).toContain('<repeat direction="backward" times="3" />')
  })

  it('start 不能设 times', () => {
    expect(() => new Repeat('start', { times: 3 })).toThrow()
  })

  it('times < 0 抛错', () => {
    expect(() => new Repeat('end', { times: -1 })).toThrow()
  })
})
