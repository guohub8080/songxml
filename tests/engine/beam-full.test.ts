import { describe, it, expect } from 'vitest'
import { Beam, Beams, T_BeamType, BEAMABLE_DURATION_TYPES } from '@engine/beam/Beam'

describe('Beam', () => {
  it('构造 type=start', () => {
    const b = new Beam('start')
    expect(b.type).toBe('start')
  })

  it('构造 type=partial direction=left', () => {
    const b = new Beam('partial', 'left', 1)
    expect(b.type).toBe('partial')
    expect(b.direction).toBe('left')
    expect(b.number).toBe(1)
  })

  it('toString', () => {
    const b = new Beam('start', undefined, 1)
    expect(b.toString()).toContain('1/start')
  })

  it('toString with direction', () => {
    const b = new Beam('partial', 'left', 1)
    expect(b.toString()).toContain('partial/left')
  })
})

describe('Beams', () => {
  it('默认空', () => {
    const bs = new Beams()
    expect(bs.length).toBe(0)
    expect(bs.beamsList).toEqual([])
  })

  it('fill(2, start)', () => {
    const bs = new Beams()
    bs.fill(2, 'start')
    expect(bs.length).toBe(2)
    expect(bs.beamsList[0].type).toBe('start')
    expect(bs.beamsList[0].number).toBe(1)
    expect(bs.beamsList[1].number).toBe(2)
  })

  it('fill 默认 type=start', () => {
    const bs = new Beams()
    bs.fill(1)
    expect(bs.beamsList[0].type).toBe('start')
  })

  it('setAll', () => {
    const bs = new Beams()
    bs.fill(2, 'start')
    bs.setAll('continue')
    expect(bs.beamsList[0].type).toBe('continue')
    expect(bs.beamsList[1].type).toBe('continue')
  })

  it('append', () => {
    const bs = new Beams()
    bs.append(new Beam('start', undefined, 1))
    expect(bs.length).toBe(1)
  })

  it('getByNumber', () => {
    const bs = new Beams()
    bs.fill(3, 'start')
    const b = bs.getByNumber(2)
    expect(b).toBeDefined()
    expect(b!.number).toBe(2)
  })

  it('getTypes', () => {
    const bs = new Beams()
    bs.fill(2, 'start')
    expect(bs.getTypes()).toEqual(['start', 'start'])
  })

  it('迭代', () => {
    const bs = new Beams()
    bs.fill(2, 'start')
    const types: string[] = []
    for (const b of bs) {
      types.push(b.type!)
    }
    expect(types).toEqual(['start', 'start'])
  })

  it('toString', () => {
    const bs = new Beams()
    bs.fill(2, 'start')
    expect(bs.toString()).toContain('1/start')
    expect(bs.toString()).toContain('2/start')
  })

  it('toElements', () => {
    const bs = new Beams()
    bs.fill(2, 'start')
    const els = bs.toElements()
    expect(els.length).toBe(2)
  })
})

describe('BEAMABLE_DURATION_TYPES', () => {
  it('eighth 可连杠', () => {
    expect(BEAMABLE_DURATION_TYPES.has('eighth')).toBe(true)
  })
  it('quarter 不可连杠', () => {
    expect(BEAMABLE_DURATION_TYPES.has('quarter')).toBe(false)
  })
})
