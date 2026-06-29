import { describe, it, expect } from 'vitest'
import { Stream } from '@engine/stream/base'
import { Measure } from '@engine/stream/measure'
import { Score, Part } from '@engine/stream/Score'
import { Note } from '@engine/note/Note'
import { TrebleClef, BassClef } from '@engine/clef/Clef'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { KeySignature } from '@engine/key/KeySignature'
import { Key } from '@engine/key/KeySignature'
import { Barline } from '@engine/bar/Barline'
import { Metadata } from '@engine/metadata'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'

/**
 * 6 个 Stream 属性的行为验证：
 * clef / keySignature / timeSignature / finalBarline / metadata / secondsMap
 *
 * 对照 stream/base.py:
 * - base.py:1102 clef / 1156 timeSignature / 1219 keySignature
 * - base.py:5124 finalBarline
 * - base.py:8927 metadata
 * - base.py:8825 secondsMap
 */
describe('Stream 6 个属性', () => {
  describe('clef', () => {
    it('普通 Stream：搜索 offset 0 的 Clef 元素', () => {
      const s = new Stream()
      expect(s.clef).toBeUndefined()
      const clef = new TrebleClef()
      s.insert(0, clef)
      expect(s.clef).toBe(clef)
    })

    it('普通 Stream：setter 替换旧 Clef', () => {
      const s = new Stream()
      const old = new TrebleClef()
      const newClef = new BassClef()
      s.insert(0, old)
      s.clef = newClef
      expect(s.clef).toBe(newClef)
      // 旧的不应再在元素中
      expect(s.elements.includes(old)).toBe(false)
    })

    it('普通 Stream：setter 设为 None 移除', () => {
      const s = new Stream()
      const clef = new TrebleClef()
      s.insert(0, clef)
      s.clef = undefined
      expect(s.clef).toBeUndefined()
    })

    it('Measure：直接字段存取（不走元素搜索）', () => {
      const m = new Measure()
      expect(m.clef).toBeUndefined()
      const clef = new TrebleClef()
      m.clef = clef
      expect(m.clef).toBe(clef)
      // Measure 不把 clef 放进 _elements
      expect(m._elements.includes(clef)).toBe(false)
    })
  })

  describe('keySignature', () => {
    it('普通 Stream：搜索 offset 0 的 KeySignature 元素', () => {
      const s = new Stream()
      const ks = new KeySignature({ fifths: -2 })
      s.insert(0, ks)
      expect(s.keySignature).toBe(ks)
    })

    it('普通 Stream：Key（KeySignature 子类）也能搜到', () => {
      const s = new Stream()
      const k = new Key({ tonic: 'E', mode: 'major' })
      s.insert(0, k)
      expect(s.keySignature).toBe(k)
    })

    it('Measure：直接字段存取', () => {
      const m = new Measure()
      const ks = new KeySignature({ fifths: 3 })
      m.keySignature = ks
      expect(m.keySignature).toBe(ks)
    })
  })

  describe('timeSignature', () => {
    it('普通 Stream：搜索 offset 0 的 TimeSignature 元素', () => {
      const s = new Stream()
      const ts = new TimeSignature({ beats: 3, beatType: 4 })
      s.insert(0, ts)
      expect(s.timeSignature).toBe(ts)
    })

    it('Measure：直接字段存取', () => {
      const m = new Measure()
      const ts = new TimeSignature({ beats: 6, beatType: 8 })
      m.timeSignature = ts
      expect(m.timeSignature).toBe(ts)
    })
  })

  describe('finalBarline', () => {
    it('Measure：includeFinalBarline=true 返回 Barline', () => {
      const m = new Measure()
      m.includeFinalBarline = true
      const bl = m.finalBarline
      expect(bl).toBeInstanceOf(Barline)
      expect(bl!.type).toBe('final')
    })

    it('Measure：includeFinalBarline=false 返回 undefined', () => {
      const m = new Measure()
      expect(m.finalBarline).toBeUndefined()
    })

    it('Measure：setter 设为字符串', () => {
      const m = new Measure()
      m.finalBarline = 'double'
      expect(m.includeFinalBarline).toBe(true)
      expect(m.finalBarline!.type).toBe('double')
    })

    it('Measure：setter 设为 None', () => {
      const m = new Measure()
      m.includeFinalBarline = true
      m.finalBarline = undefined
      expect(m.includeFinalBarline).toBe(false)
      expect(m.finalBarline).toBeUndefined()
    })

    it('Part：含 Measure 时透传到最后一个', () => {
      const p = new Part()
      const m1 = new Measure()
      m1.number = 1
      m1.includeFinalBarline = false
      const m2 = new Measure()
      m2.number = 2
      m2.includeFinalBarline = true
      p.append(m1)
      p.append(m2)
      const bl = p.finalBarline as Barline | undefined
      expect(bl).toBeInstanceOf(Barline)
      expect(bl!.type).toBe('final')
    })

    it('Score：含 Part 时返回列表', () => {
      const score = new Score()
      const p1 = new Part()
      const p2 = new Part()
      const m1 = new Measure()
      m1.includeFinalBarline = true
      const m2 = new Measure()
      m2.includeFinalBarline = true
      p1.append(m1)
      p2.append(m2)
      score.append(p1)
      score.append(p2)
      const bl = score.finalBarline
      expect(Array.isArray(bl)).toBe(true)
      expect((bl as Array<Barline | undefined>).length).toBe(2)
    })
  })

  describe('metadata', () => {
    it('普通 Stream：搜索 offset 0 的 Metadata 元素', () => {
      const s = new Stream()
      expect(s.metadata).toBeUndefined()
      const md = new Metadata({ title: 'Test', composer: 'Bach' })
      s.insert(0, md)
      expect(s.metadata).toBe(md)
    })

    it('普通 Stream：setter 替换旧 Metadata', () => {
      const s = new Stream()
      const old = new Metadata({ title: 'Old' })
      const newMd = new Metadata({ title: 'New' })
      s.insert(0, old)
      s.metadata = newMd
      expect(s.metadata).toBe(newMd)
      expect(s.elements.includes(old)).toBe(false)
    })

    it('普通 Stream：设为 None 移除', () => {
      const s = new Stream()
      const md = new Metadata({ title: 'Test' })
      s.insert(0, md)
      s.metadata = undefined
      expect(s.metadata).toBeUndefined()
    })
  })

  describe('secondsMap', () => {
    it('默认 120 BPM 计算正确', () => {
      //  docstring: mm1=120BPM, n1=quarter, n2=half
      // om[1] (n1): offsetSeconds=0, endTimeSeconds=0.5
      // om[3] (n2): offsetSeconds=0.5, endTimeSeconds=1.5
      const s = new Stream()
      const mm1 = new MetronomeMark({ number: 120 })
      const n1 = new Note('C4', { duration: 1 })  // quarter
      const clef1 = new TrebleClef()
      const n2 = new Note('D4', { duration: 2 })  // half
      s.append(mm1)
      s.append(n1)
      s.append(clef1)
      s.append(n2)
      const om = s.secondsMap
      // 找到 n2 的 entry（第 4 个元素，index 3）
      const n2Entry = om.find(e => e.element === n2)
      expect(n2Entry).toBeDefined()
      expect(n2Entry!.offsetSeconds).toBeCloseTo(0.5, 5)
      expect(n2Entry!.endTimeSeconds).toBeCloseTo(1.5, 5)
      expect(n2Entry!.durationSeconds).toBeCloseTo(1.0, 5)
    })

    it('60 BPM 时每个 quarter = 1 秒', () => {
      const s = new Stream()
      const mm = new MetronomeMark({ number: 60 })
      const n = new Note('C4', { duration: 1 })
      s.append(mm)
      s.append(n)
      const om = s.secondsMap
      const nEntry = om.find(e => e.element === n)
      expect(nEntry).toBeDefined()
      expect(nEntry!.offsetSeconds).toBeCloseTo(0, 5)
      expect(nEntry!.endTimeSeconds).toBeCloseTo(1.0, 5)
    })

    it('无 MetronomeMark 时默认 120 BPM', () => {
      const s = new Stream()
      const n = new Note('C4', { duration: 1 })
      s.append(n)
      const om = s.secondsMap
      const nEntry = om.find(e => e.element === n)
      expect(nEntry).toBeDefined()
      // 120 BPM → 0.5 秒/quarter
      expect(nEntry!.endTimeSeconds).toBeCloseTo(0.5, 5)
    })

    it('每个 entry 包含 voiceIndex', () => {
      const s = new Stream()
      const n = new Note('C4', { duration: 1 })
      s.append(n)
      const om = s.secondsMap
      expect(om[0].voiceIndex).toBeDefined()
      expect(typeof om[0].voiceIndex).toBe('number')
    })
  })
})
