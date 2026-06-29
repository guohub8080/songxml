import { describe, it, expect } from 'vitest'
import { StaffGroup, StaffGroupException } from '@engine/layout'
import { Part } from '@engine/stream/Score'

describe('StaffGroup（对照 layout.py:394）', () => {
  it('构造带 name/symbol', () => {
    const p1 = new Part({ id: 'P1' })
    const p2 = new Part({ id: 'P2' })
    const sg = new StaffGroup([p1, p2], { name: 'Marimba', symbol: 'brace' })
    expect(sg.name).toBe('Marimba')
    expect(sg.symbol).toBe('brace')
    expect(sg.barTogether).toBe(true)
  })
  it('barTogether 设置', () => {
    const sg = new StaffGroup([], { barTogether: false })
    expect(sg.barTogether).toBe(false)
  })
  it('symbol 校验', () => {
    const sg = new StaffGroup([], { symbol: 'bracket' })
    expect(sg.symbol).toBe('bracket')
  })
  it('StaffGroupException 可构造', () => {
    expect(new StaffGroupException('test').message).toBe('test')
  })
})
