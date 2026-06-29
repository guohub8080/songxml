import { describe, it, expect } from 'vitest'
import {
  RepeatMark, RepeatExpression, RepeatExpressionMarker,
  Coda, Segno, Fine,
  DaCapo, DaCapoAlFine, DaCapoAlCoda,
  AlSegno, DalSegno, DalSegnoAlFine, DalSegnoAlCoda,
} from '@engine/repeat'

describe('RepeatExpression', () => {
  it('getText/setText', () => {
    const re = new RepeatExpression()
    re.setText('test')
    expect(re.getText()).toBe('test')
  })

  it('isValidText', () => {
    const c = new Coda()
    expect(c.isValidText('Coda')).toBe(true)
    expect(c.isValidText('to Coda')).toBe(true)
    expect(c.isValidText('hello')).toBe(false)
  })

  it('toString', () => {
    const c = new Coda()
    expect(c.toString()).toContain('Coda')
  })
})

describe('Coda', () => {
  it('默认', () => {
    const c = new Coda()
    expect(c.getText()).toBe('Coda')
    expect(c.useSymbol).toBe(true)
  })
  it('自定义文字', () => {
    const c = new Coda('al Coda')
    expect(c.getText()).toBe('al Coda')
    expect(c.useSymbol).toBe(false)
  })
  it('无效文字回退默认', () => {
    const c = new Coda('hello')
    expect(c.getText()).toBe('Coda')
    expect(c.useSymbol).toBe(true)
  })
})

describe('Segno', () => {
  it('默认', () => {
    const s = new Segno()
    expect(s.getText()).toBe('Segno')
    expect(s.useSymbol).toBe(true)
  })
})

describe('Fine', () => {
  it('默认', () => {
    const f = new Fine()
    expect(f.getText()).toBe('fine')
  })
})

describe('DaCapo 系列', () => {
  it('DaCapo', () => {
    const d = new DaCapo()
    expect(d.getText()).toBe('Da Capo')
  })
  it('DaCapoAlFine', () => {
    const d = new DaCapoAlFine()
    expect(d.getText()).toContain('Fine')
  })
  it('DaCapoAlCoda', () => {
    const d = new DaCapoAlCoda()
    expect(d.getText()).toContain('Coda')
  })
  it('DalSegno', () => {
    const d = new DalSegno()
    expect(d.getText()).toBe('D.S.')
  })
  it('DalSegnoAlCoda', () => {
    const d = new DalSegnoAlCoda()
    expect(d.getText()).toContain('Coda')
  })
  it('DalSegnoAlFine', () => {
    const d = new DalSegnoAlFine()
    expect(d.getText()).toContain('Fine')
  })
  it('AlSegno', () => {
    const d = new AlSegno()
    expect(d.getText()).toContain('Segno')
  })
})

describe('RepeatExpressionCommand', () => {
  it('repeatAfterJump 默认 false', () => {
    const d = new DaCapo()
    expect(d.repeatAfterJump).toBe(false)
  })
})

describe('RepeatMark', () => {
  it('是 ProtoM21Object', () => {
    const rm = new RepeatMark()
    expect(rm.classes).toContain('RepeatMark')
  })
})
