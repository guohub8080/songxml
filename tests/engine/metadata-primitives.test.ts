import { describe, it, expect } from 'vitest'
import { SongXmlDate, DateSingle, DateRelative, DateBetween, DateSelection, Text, Copyright, Contributor, Creator } from '@engine/metadata/primitives'

describe('SongXmlDate', () => {
  it('__str__ 含 per-field error', () => {
    const d = new SongXmlDate({ year: 1805, month: 3, monthError: 'approximate' })
    expect(d.toString()).toBe('1805/03~/--')
  })
  it('loadStr 含近似符号', () => {
    const d = new SongXmlDate()
    d.loadStr('1030?/12~/?4')
    expect(d.toString()).toBe('1030?/12~/04?')
  })
  it('hasError / hasTime', () => {
    const a = new SongXmlDate({ year: 1843, month: 3, day: 3, dayError: 'approximate' })
    expect(a.hasError).toBe(true)
    const b = new SongXmlDate({ year: 1843, month: 3, day: 3, minute: 3 })
    expect(b.hasTime).toBe(true)
  })
})

describe('DateSingle', () => {
  it('str + relevance', () => {
    const ds = new DateSingle('2009/12/31', 'approximate')
    expect(ds.toString()).toBe('2009/12/31')
    expect(ds.relevance).toBe('approximate')
  })
})

describe('DateRelative', () => {
  it('prior/after', () => {
    const dr = new DateRelative('2009/12/31', 'prior')
    expect(dr.toString()).toBe('prior to 2009/12/31')
    dr.relevance = 'after'
    expect(dr.toString()).toBe('after 2009/12/31')
  })
})

describe('DateBetween / DateSelection', () => {
  it('between', () => {
    expect(new DateBetween(['2009/12/31', '2010/1/28']).toString()).toBe('2009/12/31 to 2010/01/28')
  })
  it('selection or/and', () => {
    expect(new DateSelection(['2009/12/31', '2010/1/28', '1894/1/28']).toString())
      .toBe('2009/12/31 or 2010/01/28 or 1894/01/28')
    expect(new DateSelection([1750, '1775/03?'], 'and').toString()).toBe('1750/--/-- and 1775/03?/--')
  })
})

describe('Text / Contributor / Creator', () => {
  it('Text equals', () => {
    expect(new Text('some text').equals(new Text('some text'))).toBe(true)
  })
  it('Contributor role + name + lor→orchestrator', () => {
    const c = new Contributor({ role: 'composer', name: 'Chopin' })
    expect(c.role).toBe('composer')
    expect(c.name).toBe('Chopin')
    const c2 = new Contributor({ role: 'lor', name: 'X' })
    expect(c2.role).toBe('orchestrator')
  })
  it('Contributor age (Beethoven 20552 days)', () => {
    const beeth = new Contributor({ name: 'Beethoven', role: 'composer', birth: '1770/12/17', death: '1827/3/26' })
    expect(beeth.age()?.days).toBe(20552)
  })
  it('Creator relevance', () => {
    expect(Creator.relevance).toBe('creator')
    expect(Contributor.relevance).toBe('contributor')
  })
})
