import { describe, it, expect } from 'vitest'
import { LayoutBase, ScoreLayout, PageLayout, SystemLayout, StaffLayout } from '@engine/layout'
import { Metadata, Contributor } from '@engine/metadata'

describe('Layout', () => {
  it('LayoutBase classSortOrder', () => {
    expect(new PageLayout().classSortOrder).toBe(-10)
  })

  it('ScoreLayout tenthsToMillimeters', () => {
    const sl = new ScoreLayout({ scalingMillimeters: 2.0, scalingTenths: 10 })
    expect(sl.tenthsToMillimeters(10)).toBe(2.0)
    expect(sl.tenthsToMillimeters(17)).toBe(3.4)
  })

  it('ScoreLayout 无 scaling → 0', () => {
    const sl = new ScoreLayout()
    expect(sl.tenthsToMillimeters(10)).toBe(0)
  })

  it('PageLayout 字段', () => {
    const pl = new PageLayout({ pageNumber: 4, leftMargin: 234, rightMargin: 124, pageHeight: 4000, pageWidth: 3000, isNew: true })
    expect(pl.pageNumber).toBe(4)
    expect(pl.leftMargin).toBe(234)
    expect(pl.isNew).toBe(true)
  })

  it('SystemLayout 字段', () => {
    const sl = new SystemLayout({ systemDistance: 100, topSystemDistance: 50 })
    expect(sl.systemDistance).toBe(100)
    expect(sl.topSystemDistance).toBe(50)
  })

  it('StaffLayout 字段', () => {
    const stl = new StaffLayout({ number: 2, staffDistance: 80 })
    expect(stl.number).toBe(2)
    expect(stl.staffDistance).toBe(80)
  })
})

describe('Metadata', () => {
  it('title', () => {
    const md = new Metadata({ title: 'My Piece' })
    expect(md.title).toBe('My Piece')
  })

  it('composer (string)', () => {
    const md = new Metadata({ composer: 'Bach' })
    expect(md.composer).toBe('Bach')
  })

  it('composer (array)', () => {
    const md = new Metadata()
    md.addContributor('composer', 'Strayhorn')
    md.addContributor('composer', 'Ellington')
    expect(md.contributors.length).toBe(2)
    expect(md.composer).toBe('Strayhorn')
  })

  it('copyright', () => {
    const md = new Metadata({ copyright: '© 2024' })
    expect(md.copyright).toBe('© 2024')
  })

  it('movementName', () => {
    const md = new Metadata({ movementName: 'Allegro' })
    expect(md.movementName).toBe('Allegro')
  })

  it('otl → title', () => {
    const md = new Metadata({ otl: 'Sonata' })
    expect(md.title).toBe('Sonata')
  })

  it('getContributorsByRole', () => {
    const md = new Metadata()
    md.addContributor('lyricist', 'Goethe')
    md.addContributor('composer', 'Schubert')
    const l = md.getContributorsByRole('lyricist')
    expect(l.length).toBe(1)
    expect(l[0].name).toBe('Goethe')
  })

  it('toString', () => {
    const md = new Metadata({ title: 'Symphony' })
    expect(md.toString()).toContain('Symphony')
  })
})
