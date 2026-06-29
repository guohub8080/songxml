import { describe, it, expect } from 'vitest'
import { renderToXmlFragment } from '@engine/musicxml/renderToXml'
import { Chord } from '@engine/chord/Chord'
import { Note } from '@engine/note/Note'
import { Pitch } from '@engine/pitch/Pitch'

describe('Chord 构造', () => {
  it('字符串数组', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    expect(c.length).toBe(3)
    expect(c.pitches[0].name).toBe('C')
  })

  it('空字符串', () => {
    const c = new Chord([])
    expect(c.length).toBe(0)
  })

  it('Note 对象', () => {
    const c = new Chord([new Note('C4'), new Note('E4')])
    expect(c.length).toBe(2)
  })

  it('Pitch 对象', () => {
    const c = new Chord([new Pitch('C4'), new Pitch('G4')])
    expect(c.length).toBe(2)
    expect(c.pitches[0].step).toBe('C')
  })
})

describe('Chord pitches', () => {
  it('pitches getter', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    expect(c.pitches.map(p => p.nameWithOctave)).toEqual(['C4', 'E4', 'G4'])
  })

  it('pitches setter', () => {
    const c = new Chord(['C4'])
    c.pitches = [new Pitch('D4'), new Pitch('F4')]
    expect(c.pitches.length).toBe(2)
    expect(c.pitches[0].step).toBe('D')
  })

  it('pitchClasses', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    expect(c.pitchClasses).toEqual([0, 4, 7])
  })
})

describe('Chord add/remove', () => {
  it('add 字符串', () => {
    const c = new Chord(['C4', 'E4'])
    c.add('G4')
    expect(c.length).toBe(3)
  })

  it('add Note', () => {
    const c = new Chord(['C4'])
    c.add(new Note('E4'))
    expect(c.length).toBe(2)
  })

  it('remove 字符串', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    c.remove('E4')
    expect(c.length).toBe(2)
    expect(c.pitches.map(p => p.step)).toEqual(['C', 'G'])
  })

  it('remove 不存在抛错', () => {
    const c = new Chord(['C4', 'E4'])
    expect(() => c.remove('D5')).toThrow()
  })
})

describe('Chord bass/highest', () => {
  it('bass', () => {
    const c = new Chord(['E4', 'C4', 'G4'])
    c.sortPitches()
    expect(c.bass()!.nameWithOctave).toBe('C4')
  })

  it('highestPitch', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    expect(c.highestPitch()!.nameWithOctave).toBe('G4')
  })
})

describe('Chord hasPitchOf', () => {
  it('包含', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    expect(c.hasPitchOf(new Pitch('E4'))).toBe(true)
  })
  it('不包含', () => {
    const c = new Chord(['C4', 'E4'])
    expect(c.hasPitchOf(new Pitch('G4'))).toBe(false)
  })
})

describe('Chord removeRedundantPitchNames', () => {
  it('删除重复', () => {
    const c = new Chord(['C4', 'E4', 'C4', 'G4'])
    c.removeRedundantPitchNames()
    expect(c.length).toBe(3)
  })
})

describe('Chord tie', () => {
  it('tie 设置应用到所有 note', () => {
    const c = new Chord(['C4', 'E4'])
    c.tie = { type: 'start' } as never
    expect(c.tie).toBeDefined()
  })
})

describe('Chord volume', () => {
  it('默认 volume', () => {
    const c = new Chord(['C4', 'E4'])
    const v = c.volume
    expect(v).toBeDefined()
  })

  it('hasComponentVolumes', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    expect(c.hasComponentVolumes()).toBe(false)
    c.setVolumes([60, 70, 80])
    expect(c.hasComponentVolumes()).toBe(true)
  })

  it('setVolumes', () => {
    const c = new Chord(['C4', 'E4'])
    c.setVolumes([64, 90])
    expect(c.notes[0].volume.velocity).toBe(64)
    expect(c.notes[1].volume.velocity).toBe(90)
  })
})

describe('Chord toElement', () => {
  it('3 个音 → 3 note + 2 chord', () => {
    const c = new Chord(['C4', 'E4', 'G4'], { duration: 1 })
    const xml = renderToXmlFragment(c.toElement())
    expect((xml.match(/<note>/g) || []).length).toBe(3)
    expect((xml.match(/<chord \/>/g) || []).length).toBe(2)
    expect(xml).toContain('<duration>10080</duration>')
  })
})

describe('Chord 迭代', () => {
  it('for of', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    const steps: string[] = []
    for (const n of c) {
      steps.push(n.pitch.step)
    }
    expect(steps).toEqual(['C', 'E', 'G'])
  })
})

describe('Chord invert', () => {
  it('第一转位', () => {
    const c = new Chord(['C4', 'E4', 'G4'])
    const c2 = c.invert()
    expect(c2.bass()!.step).toBe('E')
  })
})

describe('Chord closedPosition', () => {
  it('排序并密集', () => {
    const c = new Chord(['C4', 'G4', 'E4'])
    const c2 = c.closedPosition()
    expect(c2.pitches[0].step).toBe('C')
    expect(c2.pitches[1].step).toBe('E')
    expect(c2.pitches[2].step).toBe('G')
  })
})
